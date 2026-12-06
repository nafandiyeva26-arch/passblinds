// Run against the local Vite server: npm run dev -- --host 127.0.0.1 --port 5173.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const origin = 'http://127.0.0.1:5173';
const get = (path) => globalThis.fetch(origin + path);
let flipDependency;
test('catalog route, lazy modules, PDF parser, worker and byte ranges are available', async () => {
  assert.equal((await get('/catalog')).status, 200);
  const viewer = await get('/src/CatalogViewer.tsx');
  assert.equal(viewer.status, 200);
  const code = await viewer.text();
  const flip = await get('/src/CatalogFlipbook.tsx');
  assert.equal(flip.status, 200);
  const flipCode = await flip.text();
  flipDependency = flipCode.match(/"([^"\n]*\/page-flip\.js\?v=[^"\n]+)"/)[1];
  const dependency = await get(flipDependency);
  assert.equal(dependency.status, 200);
  assert.match(await dependency.text(), /PageFlip/);
  const parser = code.match(/"([^"\n]*\/pdfjs-dist\.js\?v=[^"\n]+)"/)[1];
  assert.equal((await get(parser)).status, 200);
  const worker = await get('/node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
  assert.equal(worker.status, 200);
  const pdf = await globalThis.fetch(origin + '/passblinds-catalog.pdf', {
    headers: { Range: 'bytes=0-99' }
  });
  assert.equal(pdf.status, 206);
  assert.match(pdf.headers.get('content-type'), /application\/pdf/);
  assert.equal((await pdf.arrayBuffer()).byteLength, 100);
});
test('production prerender cannot invalidate an open dev catalog dependency URL', async () => {
  const before = await readFile('node_modules/.vite/deps/_metadata.json');
  execFileSync('npm', ['run', 'build'], {
    stdio: 'pipe',
    timeout: 30000
  });
  assert.deepEqual(
    await readFile('node_modules/.vite/deps/_metadata.json'),
    before
  );
  assert.equal((await get(flipDependency)).status, 200);
});

test('development server denies deployment archives and private backend artifacts', async () => {
  for (const path of [
    '/deployment/passblinds-private.zip',
    '/deployment/private_backend/mail-config.example.php',
    '/deployment/private_backend/vendor/autoload.php'
  ])
    assert.equal((await get(path)).status, 403, path);
});
