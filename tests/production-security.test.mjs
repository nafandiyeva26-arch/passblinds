import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, lstat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new globalThis.URL('../', import.meta.url));
const dist = join(root, 'dist');
async function walk(directory) {
  const files = [];
  for (const entry of await readdir(directory)) {
    const path = join(directory, entry);
    const stat = await lstat(path);
    assert.equal(stat.isSymbolicLink(), false, `No production symlinks: ${relative(dist, path)}`);
    if (stat.isDirectory()) files.push(...await walk(path));
    else files.push(path);
  }
  return files;
}
const files = await walk(dist);
test('production tree contains no private backend, configuration, vendor, runtime or source maps', () => {
  for (const path of files) {
    const name = relative(dist, path);
    assert.doesNotMatch(name, /(^|[/\\])(server|vendor|runtime|tests|\.tools|\.git)([/\\]|$)|(^|[/\\])\.env|mail-config|\.map$/i);
    if (name.endsWith('.php')) assert.equal(name, join('api', 'quote.php'));
  }
});
test('public PHP bootstrap is copied unchanged', async () => {
  assert.deepEqual(await readFile(join(dist, 'api/quote.php')), await readFile(join(root, 'public/api/quote.php')));
});
test('production text does not contain test secrets, legacy provider keys or credential assignments', async () => {
  for (const path of files.filter(path => /\.(?:html|css|js|mjs|json|php)$/i.test(path))) {
    const text = await readFile(path, 'utf8');
    assert.doesNotMatch(text, /private-canary-password|test-only-not-real|unchanged-private-canary|RESEND_API_KEY|api\.resend\.com|(?:SMTP_PASSWORD|smtp_password)\s*[:=]\s*["'][^"']+["']/i, `Sensitive marker in ${relative(dist, path)}`);
  }
});

test('clean deployment artifact contains no byte-identical duplicate files', async () => {
  const hashes = new Map();
  for (const path of files) {
    const hash = createHash('sha256').update(await readFile(path)).digest('hex');
    assert.equal(hashes.has(hash), false, `Duplicate generated file: ${relative(dist, path)}`);
    hashes.set(hash, path);
  }
});
