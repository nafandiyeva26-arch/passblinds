import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { CatalogPageCache, catalogPageWindow } from '../src/catalogPageCache.ts';

test('page windows preserve first, final and deep-linked pages without exceeding ten', () => {
  for (const index of [0, 1, 4, 32, 63, 64]) {
    const window = catalogPageWindow(index, 65);
    assert.ok(window.includes(index));
    assert.ok(window.length <= 10);
    assert.ok(window.every(page => page >= 0 && page < 65));
  }
});
test('visiting all 65 pages retains at most ten resources and releases every evicted URL', async () => {
  let live = 0; let peak = 0; let released = 0;
  const cache = new CatalogPageCache(async () => {
    live++; peak = Math.max(peak, live);
    return () => { live--; released++; };
  });
  for (let page = 0; page < 65; page++) {
    const window = catalogPageWindow(page, 65); cache.retain(window);
    await Promise.all(window.map(index => cache.ready(index)));
  }
  assert.ok(peak <= 10);
  cache.dispose();
  assert.equal(live, 0); assert.ok(released >= 65);
});
test('render concurrency remains two, with stale queued work skipped', async () => {
  let active = 0; let peak = 0;
  const started = []; const complete = [];
  const cache = new CatalogPageCache(async (index) => {
    active++; peak = Math.max(peak, active); started.push(index);
    await new Promise(resolve => complete.push(resolve));
    active--; return () => {};
  });
  cache.retain([0,1,2,3,4]);
  assert.deepEqual(started, [0,1]);
  cache.retain([10,11]);
  complete.splice(0).forEach(resolve => resolve()); await tick();
  assert.deepEqual(started, [0,1,10,11]);
  complete.splice(0).forEach(resolve => resolve());
  await Promise.all([cache.ready(10),cache.ready(11)]);
  assert.equal(peak, 2); cache.dispose();
});
test('eviction aborts running render tasks and disposes resources returned after cancellation', async () => {
  let aborts = 0; let released = 0; let finish;
  const cache = new CatalogPageCache(async (_index, signal) => {
    signal.addEventListener('abort', () => aborts++);
    await new Promise(resolve => { finish = resolve; });
    return () => released++;
  });
  cache.retain([1]); const pending = cache.ready(1);
  cache.dispose(); finish(); await pending; await tick();
  assert.equal(aborts, 1); assert.equal(released, 1);
});
test('evicted pages are rendered again when revisited', async () => {
  const loaded = [];
  const cache = new CatalogPageCache(async index => { loaded.push(index); return () => {}; });
  cache.retain([1]); await cache.ready(1);
  cache.retain([2]); await cache.ready(2);
  cache.retain([1]); await cache.ready(1);
  assert.deepEqual(loaded, [1,2,1]); cache.dispose();
});
test('render errors reach the viewer and disposal remains safe', async () => {
  const cache = new CatalogPageCache(async () => { throw new Error('mock render failure'); });
  cache.retain([0]); await assert.rejects(cache.ready(0), /mock render failure/); cache.dispose();
});
