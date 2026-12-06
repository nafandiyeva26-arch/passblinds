import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolveConfig, isFileServingAllowed } from 'vite';

const root = fileURLToPath(new globalThis.URL('../', import.meta.url));
const config = await resolveConfig({ root, envDir: false }, 'serve');
for (const path of [
  'server/mail-config.php',
  'deployment/private_backend/mail-config.php',
  'deployment/private_backend/vendor/autoload.php',
  'deployment/passblinds-private.zip',
  'server/vendor/autoload.php',
  'server/runtime/quote.log',
  '.tools/composer-home/auth.json',
  'tests/.runtime/customer.json',
  '.env',
  '.env.production',
  '.git/config'
]) {
  test(`Vite denies private path: ${path}`, () => {
    assert.equal(isFileServingAllowed(config, `/@fs/${root}${path}`), false);
  });
}
test('Vite retains access to the actual frontend and PHP bootstrap', () => {
  assert.equal(isFileServingAllowed(config, `/@fs/${root}src/main.tsx`), true);
  assert.equal(
    isFileServingAllowed(config, `/@fs/${root}public/api/quote.php`),
    true
  );
});
test('production source maps remain disabled', () =>
  assert.equal(config.build.sourcemap, false));
