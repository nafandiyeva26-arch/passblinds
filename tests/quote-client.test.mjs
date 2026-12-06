import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { createQuoteClient, validateQuote, quoteLimits } from '../src/quoteClient.ts';

const fixtures = JSON.parse(await readFile(new globalThis.URL('./quote-cases.json', import.meta.url), 'utf8'));
for (const fixture of fixtures.cases) {
  test(`validation: ${fixture.name}`, () => {
    assert.equal(Object.keys(validateQuote({ ...fixtures.base, ...fixture.patch })).length === 0, fixture.valid);
  });
}
for (const [field, limit] of Object.entries(quoteLimits)) {
  test(`rejects oversized ${field}`, () => {
    assert.ok(validateQuote({ ...fixtures.base, [field]: 'x'.repeat(limit + 1) })[field]);
  });
}
test('rejects invalid Unicode and accepts a name at the Unicode character limit', () => {
  assert.ok(validateQuote({ ...fixtures.base, fullName: '\uD800' }).fullName);
  assert.equal(validateQuote({ ...fixtures.base, fullName: '李'.repeat(120) }).fullName, undefined);
});
const response = (body, status = 200, type = 'application/json') => new globalThis.Response(body, { status, headers: { 'Content-Type': type } });
test('sends PHP endpoint, actual honeypot and all fields; only explicit success resolves', async () => {
  let captured;
  const send = createQuoteClient(async (url, init) => { captured = { url, init }; return response('{"ok":true}'); });
  await send(fixtures.base, 'honeypot-filled', 12345);
  assert.equal(captured.url, '/api/quote.php');
  assert.deepEqual(JSON.parse(captured.init.body), { ...fixtures.base, website: 'honeypot-filled', formStartedAt: 12345 });
});
for (const [name, body, status, type] of [
  ['HTML fallback', '<html>homepage</html>', 200, 'text/html'],
  ['malformed JSON', '{', 200, 'application/json'],
  ['empty success', '{}', 200, 'application/json'],
  ['string success', '{"ok":"true"}', 200, 'application/json'],
  ['array', '[]', 200, 'application/json'],
  ['null', 'null', 200, 'application/json'],
  ['HTTP failure with ok', '{"ok":true}', 500, 'application/json'],
]) {
  test(`rejects ${name}`, async () => {
    await assert.rejects(createQuoteClient(async () => response(body, status, type))(fixtures.base, '', 12345));
  });
}
test('reports safe server errors', async () => {
  await assert.rejects(createQuoteClient(async () => response('{"error":"Too many requests."}', 429))(fixtures.base, '', 12345), /Too many requests/);
});
test('blocks concurrent submissions and releases lock after completion', async () => {
  let release;
  let calls = 0;
  const send = createQuoteClient(async () => { calls++; await new Promise(resolve => { release = resolve; }); return response('{"ok":true}'); });
  const first = send(fixtures.base, '', 12345);
  await assert.rejects(send(fixtures.base, '', 12345), /already being sent/);
  assert.equal(calls, 1);
  release(); await first;
  const second = send(fixtures.base, '', 12345);
  release(); await second;
  assert.equal(calls, 2);
});
test('timeout aborts fetch and permits a later attempt', async () => {
  let calls = 0;
  const send = createQuoteClient(async (_url, init) => {
    if (++calls === 2) return response('{"ok":true}');
    await delay(1000, undefined, { signal: init.signal });
    return response('{"ok":true}');
  }, 10);
  await assert.rejects(send(fixtures.base, '', 12345), /timed out/);
  await send(fixtures.base, '', 12345);
});
test('unmount cancellation aborts delivery confirmation', async () => {
  const controller = new globalThis.AbortController();
  const send = createQuoteClient(async (_url, init) => {
    await delay(1000, undefined, { signal: init.signal });
    return response('{"ok":true}');
  });
  const pending = send(fixtures.base, '', 12345, controller.signal);
  controller.abort();
  await assert.rejects(pending, /cancelled/);
});

test('blocks redirects and cross-origin transmission at fetch level', async () => {
  const send = createQuoteClient(async (_url, init) => {
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.cache, 'no-store');
    return response('{"ok":true}');
  });
  await send(fixtures.base, '', 12345);
});
test('never accepts a redirected success response', async () => {
  const redirected = response('{"ok":true}');
  Object.defineProperty(redirected, 'redirected', { value: true });
  await assert.rejects(createQuoteClient(async () => redirected)(fixtures.base, '', 12345));
});
test('server and network exceptions cannot expose arbitrary sensitive messages', async () => {
  for (const fetcher of [
    async () => response('{"error":"private-canary-password"}', 502),
    async () => { throw new Error('private-canary-password'); }
  ]) {
    await assert.rejects(createQuoteClient(fetcher)(fixtures.base, '', 12345), (error) => !error.message.includes('private-canary'));
  }
});
test('cancellation before submission never confirms success, even if a transport ignores abort', async () => {
  const controller = new globalThis.AbortController(); controller.abort();
  await assert.rejects(createQuoteClient(async () => response('{"ok":true}'))(fixtures.base, '', 12345, controller.signal), /cancelled/);
});
test('JSON success with a misleading content type is rejected', async () => {
  await assert.rejects(createQuoteClient(async () => response('{"ok":true}', 200, 'text/plain; application/json'))(fixtures.base, '', 12345));
});
