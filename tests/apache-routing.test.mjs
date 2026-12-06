// Actual local Apache HTTP/TLS regression tests. No production host is contacted.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdir,
  readFile,
  writeFile,
  cp,
  chmod,
  mkdtemp
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
const root = resolve('.'),
  work = resolve('.tools/apache-phase5');
const publicRoot = resolve(
  globalThis.process.env.PASSBLINDS_PUBLIC_ROOT || 'dist'
);
const privateSource = resolve(
  globalThis.process.env.PASSBLINDS_PRIVATE_SOURCE || 'server'
);
for (const path of [publicRoot, privateSource])
  assert.ok(path.startsWith(root + '/'), 'Fixture paths stay inside workspace');
const name = 'passblinds-phase5-' + globalThis.process.pid;
const image = 'wordpress:6.8-php8.3-apache'; // Cached tooling only; no WordPress startup/code is used.
const docker = (args) =>
  execFileSync('docker', args, {
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 4 * 1024 * 1024
  });
await mkdir(work, { recursive: true });
const privateRoot = await mkdtemp(work + '/private-');
await chmod(privateRoot, 0o700);
for (const part of ['src', 'vendor'])
  await cp(privateSource + '/' + part, privateRoot + '/' + part, {
    recursive: true
  });
await writeFile(
  privateRoot + '/mail-config.php',
  `<?php return [
'smtp'=>['host'=>'127.0.0.1','port'=>1,'encryption'=>'smtps','username'=>'fixture-unused','password'=>'fixture-unused'],
'allowed_origins'=>['https://passblinds.com'],'rate_limit_secret'=>str_repeat('fixture-only-',4)];`,
  { mode: 0o600 }
);
await chmod(privateRoot + '/mail-config.php', 0o600);
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    work + '/key.pem',
    '-out',
    work + '/cert.pem',
    '-days',
    '2',
    '-subj',
    '/CN=passblinds.com'
  ],
  { stdio: 'ignore' }
);
const modules = [
  'mpm_prefork',
  'authz_core',
  'mime',
  'dir',
  'headers',
  'rewrite',
  'setenvif',
  'filter',
  'deflate',
  'socache_shmcb',
  'ssl',
  'env'
];
const configuration = `ServerRoot "${work}"
PidFile "${work}/httpd.pid"
ServerName passblinds.com
Listen 127.0.0.1:18443
Listen 127.0.0.1:18085
${modules.map((m) => `LoadModule ${m}_module /usr/lib/apache2/modules/mod_${m}.so`).join('\n')}
LoadModule php_module /usr/lib/apache2/modules/libphp.so
User #${globalThis.process.getuid()}
Group #${globalThis.process.getgid()}
ErrorLog "${work}/error.log"
LogLevel warn
TypesConfig "${work}/mime.types"
DocumentRoot "${publicRoot}"
<Directory "${publicRoot}">
 AllowOverride All
 Require all granted
</Directory>
<FilesMatch "\\.php$">
 SetHandler application/x-httpd-php
</FilesMatch>
SetEnv PASSBLINDS_PRIVATE_DIR "${privateRoot}"
php_admin_flag display_errors Off
php_admin_value disable_functions mail,fsockopen,pfsockopen,stream_socket_client
php_admin_value error_log "${work}/php-error.log"
<VirtualHost 127.0.0.1:18085>
 SSLEngine off
</VirtualHost>
<VirtualHost 127.0.0.1:18443>
 SSLEngine on
 SSLCertificateFile "${work}/cert.pem"
 SSLCertificateKeyFile "${work}/key.pem"
</VirtualHost>
`;
await writeFile(
  work + '/mime.types',
  'text/html html\ntext/plain txt\nimage/jpeg jpg jpeg\nimage/png png\n'
);
await writeFile(work + '/httpd.conf', configuration);
const id = docker(['image', 'inspect', '--format', '{{.Id}}', image]).trim();
const containerArgs = [
  '--rm',
  '--pull=never',
  '--network',
  'none',
  '--user',
  `${globalThis.process.getuid()}:${globalThis.process.getgid()}`,
  '--cap-drop=ALL',
  '--security-opt',
  'no-new-privileges',
  '--mount',
  `type=bind,src=${root},dst=${root},readonly`,
  '--mount',
  `type=bind,src=${work},dst=${work}`,
  '--entrypoint',
  'apache2',
  id
];
globalThis.console.log(
  'Testing cached Apache/PHP tooling image ' + id + ' with networking disabled.'
);
docker(['run', ...containerArgs, '-t', '-f', work + '/httpd.conf']);
docker([
  'run',
  '-d',
  '--name',
  name,
  ...containerArgs,
  '-X',
  '-f',
  work + '/httpd.conf'
]);
after(async () => {
  if (globalThis.process.env.PASSBLINDS_KEEP_APACHE_FOR_BROWSER === '1') {
    await writeFile(
      work + '/browser-container.json',
      JSON.stringify({ name, root, publicRoot, privateRoot })
    );
  } else docker(['stop', '--time', '2', name]);
});
const responses = [];
after(async () => {
  await writeFile(
    work + '/http-results.json',
    JSON.stringify(responses, null, 2) + '\n'
  );
});
async function request(
  path,
  headers = {},
  secure = true,
  method = 'GET',
  body = ''
) {
  const raw = execFileSync(
    'docker',
    ['exec', '-i', name, 'php', root + '/tests/apache-http-client.php'],
    {
      input: JSON.stringify({ path, headers, secure, method, body }),
      encoding: 'utf8',
      timeout: 10000,
      maxBuffer: 4 * 1024 * 1024
    }
  );
  const r = JSON.parse(raw);
  r.body = globalThis.Buffer.from(r.body, 'base64');
  responses.push({
    method,
    path,
    host: headers.Host || 'passblinds.com',
    secure,
    status: r.status,
    headers: r.headers,
    bodyBytes: r.body.length
  });
  return r;
}
let ready = false;
for (let i = 0; i < 30; i++) {
  try {
    await request('/');
    ready = true;
    break;
  } catch {
    await delay(100);
  }
}
assert.ok(ready, 'Local container Apache did not become ready');
test('home and direct/refreshed catalog return different static documents', async () => {
  for (const [path, file] of [
    ['/', 'dist/index.html'],
    ['/catalog', 'dist/catalog/index.html'],
    ['/catalog?page=3', 'dist/catalog/index.html']
  ]) {
    const r = await request(path);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, await readFile(file));
    assert.match(r.headers['cache-control'], /no-cache/);
  }
});
test('canonical HTTP, authority and duplicate page paths redirect once', async () => {
  for (const [path, host, secure, target] of [
    ['/catalog', 'passblinds.com', false, 'https://passblinds.com/catalog'],
    ['/', 'www.passblinds.com', true, 'https://passblinds.com/'],
    ['/catalog/', 'passblinds.com', true, 'https://passblinds.com/catalog'],
    [
      '/catalog/index.html',
      'passblinds.com',
      true,
      'https://passblinds.com/catalog'
    ],
    ['/index.html', 'passblinds.com', true, 'https://passblinds.com/']
  ]) {
    const r = await request(path, { Host: host }, secure);
    assert.equal(r.status, 301, path);
    assert.equal(r.headers.location, target);
  }
});
test('unknown URLs, missing assets and API routes never fall back to homepage success', async () => {
  for (const path of [
    '/unknown',
    '/unknown/deep',
    '/assets/missing.js',
    '/api/missing',
    '/wp-login.php',
    '/404.html'
  ]) {
    const r = await request(path);
    assert.equal(r.status, 404, path);
    assert.match(r.body.toString(), /Page not found/);
    assert.match(r.headers['x-robots-tag'], /noindex/);
  }
  const api = await request('/api/quote.php');
  assert.equal(api.status, 405);
  assert.equal(api.headers.allow, 'POST');
  assert.notEqual(JSON.parse(api.body).ok, true);
  assert.equal(typeof JSON.parse(api.body).error, 'string');
  assert.ok(!api.body.toString().includes('REQUEST A'));
  assert.equal(api.headers['cache-control'], 'no-store');
});
test('private, dotfile and source-map paths are denied', async () => {
  for (const path of [
    '/.env',
    '/server/mail-config.php',
    '/vendor/autoload.php',
    '/migration/redirect-map.csv',
    '/assets/index.js.map',
    '/.vite/manifest.json'
  ])
    assert.equal((await request(path)).status, 403, path);
});
test('real assets retain MIME types and intended caching', async () => {
  const manifest = JSON.parse(await readFile('dist/.vite/manifest.json'));
  for (const [path, type, cache] of [
    ['/' + manifest['index.html'].file, 'text/javascript', 'immutable'],
    ['/fonts/manrope-v23-5.woff2', 'font/woff2', 'max-age=86400'],
    ['/images/passblinds-logo.webp', 'image/webp', 'max-age=86400'],
    ['/sitemap.xml', 'application/xml', 'max-age=3600']
  ]) {
    const r = await request(path);
    assert.equal(r.status, 200);
    assert.ok(r.headers['content-type'].startsWith(type));
    assert.ok(r.headers['cache-control'].includes(cache));
    assert.deepEqual(r.body, await readFile('dist' + path));
  }
});
test('security headers and HTML gzip work without compressing PDF ranges', async () => {
  const home = await request('/', { 'Accept-Encoding': 'gzip' });
  assert.equal(home.headers['x-content-type-options'], 'nosniff');
  assert.equal(home.headers['x-frame-options'], 'DENY');
  assert.match(
    home.headers['content-security-policy'],
    /worker-src 'self' blob:/
  );
  assert.equal(home.headers['content-encoding'], 'gzip');
  assert.deepEqual(gunzipSync(home.body), await readFile('dist/index.html'));
  const pdf = await request('/passblinds-catalog.pdf', {
    Range: 'bytes=0-99',
    'Accept-Encoding': 'gzip'
  });
  assert.equal(pdf.status, 206);
  assert.equal(pdf.headers['content-range'], 'bytes 0-99/15274090');
  assert.equal(pdf.headers['content-encoding'], undefined);
  assert.equal(pdf.body.length, 100);
  assert.deepEqual(
    pdf.body,
    (await readFile('dist/passblinds-catalog.pdf')).subarray(0, 100)
  );
});

test('executed PHP enforces method, content type, JSON, origin and payload limits', async () => {
  for (const method of ['HEAD', 'PUT', 'DELETE']) {
    const r = await request('/api/quote.php', {}, true, method);
    assert.equal(r.status, 405);
    assert.equal(r.headers.allow, 'POST');
    assert.match(r.headers['content-type'], /application\/json/);
  }
  for (const [headers, body, status] of [
    [{ 'Content-Type': 'text/plain' }, '{}', 415],
    [{ 'Content-Type': 'application/json' }, '{broken', 400],
    [
      {
        'Content-Type': 'application/json',
        Origin: 'https://untrusted.invalid'
      },
      '{}',
      403
    ],
    [{ 'Content-Type': 'application/json' }, 'x'.repeat(16385), 413],
    [{ 'Content-Type': 'application/json' }, '{}', 400]
  ]) {
    const r = await request('/api/quote.php', headers, true, 'POST', body);
    assert.equal(r.status, status);
    assert.notEqual(JSON.parse(r.body).ok, true);
    assert.equal(typeof JSON.parse(r.body).error, 'string');
    assert.equal(r.headers['cache-control'], 'no-store');
  }
});

test('verified legacy redirects are one hop with valid final destinations and preserved queries', async () => {
  for (const [path, target] of [
    ['/index.html', '/'],
    ['/index.html?utm_source=legacy', '/?utm_source=legacy'],
    ['/assets/ourproducts/catalog.pdf', '/passblinds-catalog.pdf'],
    [
      '/assets/ourproducts/catalog.pdf?v=20260420',
      '/passblinds-catalog.pdf?v=20260420'
    ]
  ]) {
    for (const [secure, host] of [
      [true, 'passblinds.com'],
      [false, 'passblinds.com'],
      [true, 'www.passblinds.com']
    ]) {
      const first = await request(path, { Host: host }, secure);
      assert.equal(first.status, 301);
      assert.equal(first.headers.location, 'https://passblinds.com' + target);
      const final = await request(target, {}, true, 'HEAD');
      assert.equal(final.status, 200);
      assert.equal(final.headers.location, undefined);
    }
  }
  assert.equal((await request('/thank-you.html')).status, 404);
  const ranged = await request('/passblinds-catalog.pdf?v=20260420', {
    Range: 'bytes=0-99'
  });
  assert.equal(ranged.status, 206);
});
