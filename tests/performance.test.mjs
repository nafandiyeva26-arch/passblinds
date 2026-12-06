import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import ts from 'typescript';

const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const assets = await readJson('scripts/asset-manifest.json');
const removed = await readJson('scripts/removed-assets.json');
const fontManifest = await readJson('scripts/font-manifest.json');
const report = await readJson('scripts/performance-report.json');
const manifest = await readJson('dist/.vite/manifest.json');

function webpDimensions(bytes) {
  for (let offset = 12; offset + 8 < bytes.length;) {
    const kind = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4); const data = offset + 8;
    if (kind === 'VP8X') return [bytes.readUIntLE(data + 4, 3) + 1, bytes.readUIntLE(data + 7, 3) + 1];
    if (kind === 'VP8L') { const bits = bytes.readUInt32LE(data + 1); return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]; }
    if (kind === 'VP8 ') return [bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff];
    offset += 8 + size + (size % 2);
  }
  throw new Error('Missing WebP dimensions');
}

test('homepage static graph excludes catalog, PDF parser and PDF worker', async () => {
  const entry = manifest['index.html'];
  const catalogKey = Object.keys(manifest).find(key => key.endsWith('CatalogViewer.tsx'));
  assert.ok(catalogKey); assert.ok(manifest[catalogKey].isDynamicEntry);
  assert.ok(entry.dynamicImports.includes(catalogKey));
  const files = [];
  const visit = key => { files.push(manifest[key].file); for (const child of manifest[key].imports || []) visit(child); };
  visit('index.html');
  assert.ok(!files.includes(manifest[catalogKey].file));
  for (const file of files) {
    const code = await readFile('dist/'+file, 'utf8');
    assert.ok(!code.includes('GlobalWorkerOptions') && !code.includes('StPageFlip'));
  }
  assert.ok((await stat('dist/'+entry.file)).size < report.before.homepageJavaScriptBytes);
});
test('responsive image variants exist, retain aspect ratios and full native dimensions', async () => {
  for (const asset of assets) {
    assert.equal(asset.variants.at(-1).width, asset.width);
    for (const variant of asset.variants) {
      const bytes = await readFile(variant.file);
      if (variant.file.endsWith('.webp')) {
        assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
        const [width, height] = webpDimensions(bytes);
        assert.equal(width, variant.width);
        assert.ok(Math.abs(height - asset.height * width / asset.width) <= 1);
        if (width === asset.width) assert.equal(height, asset.height);
      }
      assert.equal(bytes.length, variant.bytes);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),variant.sha256);
      assert.ok(variant.width <= asset.width);
    }
    if (asset.path !== asset.output) assert.ok(asset.lossless || asset.ssim_score >= .975);
  }
});
test('removed files have no remaining runtime imports or CSS URLs, including template paths', async () => {
  const sources = [];
  const walk = async directory => {
    for (const name of await readdir(directory, { withFileTypes:true })) {
      if (name.isDirectory()) await walk(directory+'/'+name.name);
      else if (/\.(?:tsx?|css)$/.test(name.name)) sources.push(await readFile(directory+'/'+name.name, 'utf8'));
    }
  };
  await walk('src');
  const text = sources.join('\n');
  assert.ok(!text.includes('import.meta.glob'));
  for (const asset of removed) {
    await assert.rejects(stat(asset.file));
    assert.ok(!text.includes(asset.file.split('/').at(-1)));
  }
  for (const [file, text] of await Promise.all(['src/hero.css','src/theme.css','src/fonts.css'].map(async file => [file, await readFile(file, 'utf8')]))) {
    for (const match of text.matchAll(/url\(['"]?([^'"\s)]+)['"]?\)/g)) {
      const url = match[1]; if (url.startsWith('data:')) continue;
      const path = url.startsWith('/') ? 'public'+url : resolve(dirname(file), url);
      assert.ok((await stat(path)).isFile(), path);
    }
  }
});
test('hero stays eager/high-priority and below-fold content has responsive lazy images', async () => {
  const main = ts.createSourceFile('main.tsx', await readFile('src/main.tsx','utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const tags = [];
  const visit = node => { if(ts.isJsxSelfClosingElement(node)) tags.push(node); ts.forEachChild(node, visit); }; visit(main);
  const attrs = node => Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map(a => [a.name.getText(main), a.initializer?.getText(main)]));
  const preload = tags.find(node => node.tagName.getText(main)==='link' && attrs(node).rel==='"preload"');
  assert.equal(attrs(preload).fetchPriority, '"high"');
  const images = tags.filter(node => node.tagName.getText(main)==='img');
  assert.ok(images.length >= 6);
  for(const image of images) { assert.ok(attrs(image).srcSet); assert.ok(attrs(image).sizes); assert.equal(attrs(image).loading,'"lazy"'); }
});
test('font faces use exact downloaded bytes, preserve weights and retain their license', async () => {
  const css = await readFile('src/fonts.css','utf8');
  assert.ok(!css.includes('https://'));
  for(const weight of [400,500,600,700]) assert.ok(css.includes('font-weight: '+weight));
  for(const font of fontManifest.fonts) {
    const bytes=await readFile('public/fonts/'+font.file);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),font.sha256);
  }
  assert.match(await readFile('public/fonts/OFL-Manrope.txt','utf8'), /SIL OPEN FONT LICENSE/);
});
test('catalog PDF remains byte-for-byte identical, preserving all 65 pages', async () => {
  const bytes=await readFile('public/passblinds-catalog.pdf');
  assert.equal(bytes.length,report.pdf.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),report.pdf.sha256);
  assert.equal(report.pdf.pages,65);
});
