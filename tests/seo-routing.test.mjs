import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pages, origin, structuredData } from '../scripts/seo.mjs';
const read = (file) => readFile(file, 'utf8');
const apache = await read('dist/.htaccess');
for (const [path, file] of [
  ['/', 'dist/index.html'],
  ['/catalog', 'dist/catalog/index.html']
]) {
  const html = await read(file);
  test(`${path} has distinct indexable route metadata and static React content`, async () => {
    assert.equal((html.match(/<title>/g) || []).length, 1);
    assert.ok(html.includes(pages[path].title.replaceAll('&', '&amp;')));
    assert.ok(html.includes(`rel="canonical" href="${origin + path}"`));
    assert.ok(html.includes('name="robots" content="index,follow"'));
    for (const tag of ['og:title', 'og:description', 'og:url', 'og:image'])
      assert.ok(html.includes(`property="${tag}"`));
    for (const tag of [
      'twitter:card',
      'twitter:title',
      'twitter:description',
      'twitter:image'
    ])
      assert.ok(html.includes(`name="${tag}"`));
    assert.ok(html.includes('id="root"><'));
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    const heading = html
      .match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1]
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    assert.equal(heading, pages[path].heading);
    assert.ok(
      html.includes(path === '/' ? 'REQUEST A' : 'Materials made to live with.')
    );
    assert.doesNotMatch(
      html,
      /PRERENDER_CONTENT|ROUTE_METADATA|(?:src|href)="\/(?:src|@fs)\//
    );
    for (const match of html.matchAll(
      /(?:src|href)="(\/(?:assets|images|fonts)\/[^"?#]+)"/g
    ))
      await access('dist' + match[1]);
    if (path === '/catalog') {
      assert.match(html, /href="\/passblinds-catalog.pdf"/);
      assert.match(html, /CatalogViewer-[\w-]+\.css/);
    }
  });
  test(`${path} has valid structured data with no invented business facts`, () => {
    const json = JSON.parse(
      html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]
    );
    assert.deepEqual(json, structuredData(path));
    assert.equal(json['@graph'][0].email, 'info@passblinds.com');
    assert.doesNotMatch(
      JSON.stringify(json),
      /address|aggregateRating|review|openingHours|priceRange/
    );
    assert.equal(json['@graph'].at(-1).url, origin + path);
  });
  test(`${path} inline scripts are permitted by exact production CSP hashes`, () => {
    assert.doesNotMatch(apache, /script-src[^;]*unsafe-inline/);
    for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
      if (!match[1].trim()) continue;
      assert.ok(
        apache.includes(
          "'sha256-" +
            createHash('sha256').update(match[1]).digest('base64') +
            "'"
        )
      );
    }
  });
}
test('sitemap contains only the two actual indexable routes and robots points to it', async () => {
  const sitemap = await read('dist/sitemap.xml'),
    robots = await read('dist/robots.txt');
  assert.deepEqual(
    [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]),
    [origin + '/', origin + '/catalog']
  );
  assert.match(robots, /Allow: \/\n/);
  assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'));
  assert.doesNotMatch(sitemap, /<lastmod>/);
});
test('404 document is noindex, with no homepage canonical or success fallback', async () => {
  const html = await read('dist/404.html');
  assert.match(html, /name="robots" content="noindex,follow"/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.match(apache, /ErrorDocument 404 \/404.html/);
  assert.match(apache, /RewriteRule \^ - \[R=404,END\]/);
});
test('prerendered quote form cannot default to GET or imply non-JavaScript delivery', async () => {
  const html = await read('dist/index.html');
  const form = html.match(/<form\b[^>]*>/)[0];
  assert.match(form, /method="post"/);
  assert.match(form, /action="\/api\/quote.php"/);
  assert.match(
    html,
    /<noscript><p>Enable JavaScript to request a quote online/
  );
  assert.match(html, /\.quote-request__form[^}]*display:none/);
});
