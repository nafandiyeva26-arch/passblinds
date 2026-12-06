import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { legacyFragments } from '../src/legacyFragments.ts';
const inventory = JSON.parse(
  await readFile('migration/legacy-inventory.json', 'utf8')
);
const rows = (await readFile('migration/redirect-map.csv', 'utf8'))
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(','));
const html = await readFile('dist/index.html', 'utf8');
test('every permanent redirect has a verified public 200 source and a real destination', async () => {
  const permanent = rows.filter((row) => row[2] === '301');
  assert.equal(permanent.length, 2);
  for (const [old, target, , verified] of permanent) {
    assert.equal(verified, 'true');
    assert.ok(
      inventory.requests.some(
        (r) => r.url === 'https://passblinds.com' + old && r.status === 200
      )
    );
    assert.ok(target.startsWith('/') && !target.startsWith('//'));
    assert.notEqual(old, target);
    assert.ok(!permanent.some((row) => row[0] === target));
    await readFile(target === '/' ? 'dist/index.html' : 'dist' + target);
  }
  assert.equal(inventory.catalog_matches_project, true);
});
test('legacy fragments map only verified old sections to existing new section IDs', () => {
  for (const [old, target] of Object.entries(legacyFragments)) {
    assert.ok(
      inventory.navigation_fragments.some(
        (r) => r.url === 'https://passblinds.com/#' + old && r.fragment_present
      )
    );
    assert.ok(html.includes('id="' + target + '"'));
    assert.ok(
      rows.some(
        (row) =>
          row[0] === '/#' + old && row[1] === '/#' + target && row[2] === ''
      )
    );
  }
  assert.ok(!Object.hasOwn(legacyFragments, 'clinox-testimonial-2'));
});
test('removed confirmation and testimonials have no misleading homepage/success redirects', () => {
  for (const path of ['/thank-you.html', '/#clinox-testimonial-2'])
    assert.equal(rows.find((row) => row[0] === path)[1], '');
});
