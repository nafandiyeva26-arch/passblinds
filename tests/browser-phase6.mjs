/* global document, scrollTo, scrollY, innerHeight, innerWidth, location, getComputedStyle, PerformanceObserver, performance, setTimeout */
// Explicitly authorized Phase 6 Playwright validation. All page traffic stays local.
import { chromium } from '../.tools/browser-tools/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Buffer } from 'node:buffer';
import { URL, fileURLToPath } from 'node:url';
const exec = promisify(execFile),
  root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const catalogOnly =
  globalThis.process.env.PASSBLINDS_BROWSER_CATALOG_ONLY === '1';
const out = root + '/deployment',
  origin = 'http://127.0.0.1:5186';
await mkdir(out + '/screenshots', { recursive: true });
const fixture = JSON.parse(
  await readFile(root + '/.tools/apache-phase5/browser-container.json', 'utf8')
);
const report = {
  browser: '',
  productionHeaders: true,
  productionNodeRequired: false,
  viewportResults: [],
  cases: [],
  consoleErrors: [],
  consoleWarnings: [],
  pageErrors: [],
  failedRequests: [],
  externalRequests: [],
  proxyErrors: [],
  screenshots: [],
  catalogPagesVisited: [],
  layoutShifts: []
};
let phase = 'setup',
  expectedErrors = false;
const proxy = createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const headers = {};
    for (const [key, value] of Object.entries(req.headers))
      if (
        !['host', 'connection', 'content-length', 'accept-encoding'].includes(
          key
        )
      )
        headers[key] = value;
    // Uncompressed body on the bridge avoids changing compressed-response byte semantics.
    const input = {
      path: req.url,
      headers,
      secure: true,
      method: req.method,
      body: Buffer.concat(chunks).toString('utf8')
    };
    const child = await new Promise((resolve, reject) => {
      const job = execFile(
        'docker',
        [
          'exec',
          '-i',
          fixture.name,
          'php',
          root + '/tests/apache-http-client.php'
        ],
        { encoding: 'utf8', timeout: 30000, maxBuffer: 64 * 1024 * 1024 },
        (error, stdout) => (error ? reject(error) : resolve(stdout))
      );
      job.stdin.end(JSON.stringify(input));
    });
    const response = JSON.parse(child),
      body = Buffer.from(response.body, 'base64');
    for (const [key, value] of Object.entries(response.headers)) {
      if (
        [
          'connection',
          'transfer-encoding',
          'content-length',
          'keep-alive'
        ].includes(key)
      )
        continue;
      res.setHeader(
        key,
        key === 'location' && value.startsWith('https://passblinds.com')
          ? value.replace('https://passblinds.com', origin)
          : value
      );
    }
    res.statusCode = response.status;
    res.setHeader('content-length', body.length);
    res.end(body);
  } catch (error) {
    report.proxyErrors.push({
      phase,
      path: req.url,
      error: String(error.message)
    });
    res.statusCode = 502;
    res.end('Local test bridge failed');
  }
});
await new Promise((resolve, reject) => {
  proxy.once('error', reject);
  proxy.listen(5186, '127.0.0.1', resolve);
});
let browser, persistent;
async function record(name, fn) {
  phase = name;
  try {
    const result = await fn();
    report.cases.push({ name, status: 'PASS', ...result });
    globalThis.console.log('PASS ' + name);
  } catch (error) {
    report.cases.push({ name, status: 'FAIL', error: String(error.message) });
    globalThis.console.log('FAIL ' + name + ': ' + error.message);
  }
}
async function prepare(context) {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    report.externalRequests.push({ phase, url: url.href });
    return route.abort('blockedbyclient');
  });
  await context.addInitScript(() => {
    globalThis.__phase6Shifts = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (!entry.hadRecentInput)
          globalThis.__phase6Shifts.push({
            value: entry.value,
            time: entry.startTime,
            sources: entry.sources?.map(
              (s) => s.node?.className || s.node?.nodeName
            )
          });
    }).observe({ type: 'layout-shift', buffered: true });
  });
  context.on('page', (page) => {
    page.on('console', (message) => {
      if (message.type() === 'warning')
        report.consoleWarnings.push({ phase, text: message.text() });
      if (message.type() === 'error')
        report.consoleErrors.push({
          phase,
          expected: expectedErrors,
          text: message.text()
        });
    });
    page.on('pageerror', (error) =>
      report.pageErrors.push({ phase, error: error.message })
    );
    page.on('requestfailed', (request) =>
      report.failedRequests.push({
        phase,
        expected:
          expectedErrors ||
          request.failure()?.errorText?.includes('ERR_ABORTED'),
        url: request.url(),
        error: request.failure()?.errorText
      })
    );
  });
}
async function settle(page) {
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.locator('h1').waitFor();
}
async function noOverflow(page) {
  // Assert settled layout; entry/reveal transforms are still active after network idle.
  await page
    .waitForFunction(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
      undefined,
      { timeout: 3000 }
    )
    .catch(async () => {
      const offenders = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .map((el) => ({
            tag: el.tagName,
            class: el.className,
            rect: el.getBoundingClientRect().toJSON()
          }))
          .filter((e) => e.rect.width > 0 && e.rect.right > innerWidth + 1)
          .slice(0, 20)
      );
      await writeFile(
        out + '/overflow-diagnostic.json',
        JSON.stringify({ phase, offenders }, null, 2)
      );
    });
  const dims = await page.evaluate(() => ({
    viewport: innerWidth,
    scroll: document.documentElement.scrollWidth
  }));
  assert.ok(dims.scroll <= dims.viewport + 1, JSON.stringify(dims));
}
async function shot(page, name, fullPage = true) {
  const file = 'screenshots/' + name + '.png';
  await page.screenshot({
    path: out + '/' + file,
    fullPage,
    animations: 'disabled'
  });
  report.screenshots.push(file);
}
async function shifts(page, width, route) {
  const entries = await page.evaluate(() => globalThis.__phase6Shifts || []);
  let max = 0,
    start = 0,
    last = 0,
    sum = 0;
  for (const e of entries) {
    if (e.time - last > 1000 || e.time - start > 5000) {
      sum = 0;
      start = e.time;
    }
    sum += e.value;
    last = e.time;
    max = Math.max(max, sum);
  }
  report.layoutShifts.push({
    width,
    route,
    maxSessionCLS: max,
    total: entries.reduce((a, e) => a + e.value, 0),
    entries
  });
}
async function catalogReady(page) {
  await page.locator('.catalog-flipbook.is-ready').waitFor({ timeout: 60000 });
  assert.match(
    await page.locator('.catalog-viewer__page-count').innerText(),
    /65/
  );
  // READY follows PDF decoding; wait for PageFlip's first draw and reveal too.
  await page
    .waitForFunction(() => {
      const host = document.querySelector('.catalog-flipbook__host');
      return (
        host &&
        Number(getComputedStyle(host).opacity) >= 0.99 &&
        [...document.querySelectorAll('.catalog-flipbook__leaf img')].some(
          (img) =>
            img.complete &&
            img.naturalWidth > 0 &&
            img.getBoundingClientRect().width > 0 &&
            img.getBoundingClientRect().height > 0
        )
      );
    })
    .catch(async (error) => {
      await writeFile(
        out + '/catalog-render-diagnostic.json',
        JSON.stringify(
          await page.evaluate(() => ({
            host: document.querySelector('.catalog-flipbook__host')?.outerHTML,
            geometry: [
              '.catalog-flipbook',
              '.catalog-flipbook__host',
              '.catalog-flipbook__book',
              '.stf__wrapper',
              '.stf__block',
              '.catalog-flipbook__leaf'
            ].map((selector) => {
              const el = document.querySelector(selector);
              const s = el && getComputedStyle(el);
              return {
                selector,
                rect: el?.getBoundingClientRect().toJSON(),
                style: s && {
                  height: s.height,
                  width: s.width,
                  position: s.position,
                  display: s.display,
                  paddingBottom: s.paddingBottom,
                  boxSizing: s.boxSizing
                }
              };
            })
          })),
          null,
          2
        )
      );
      await page.screenshot({
        path: out + '/screenshots/render-diagnostic.png'
      });
      throw error;
    });
}
async function swipeNext(page, expected) {
  const host = page.locator('.catalog-flipbook__host');
  await host.scrollIntoViewIfNeeded();
  const box = await host.boundingBox();
  await page.evaluate(() => {
    globalThis.__phase6TouchTrace = [];
    if (!globalThis.__phase6TouchRecorder) {
      for (const type of [
        'touchstart',
        'touchmove',
        'touchend',
        'mousedown',
        'mouseup',
        'click'
      ])
        document.addEventListener(
          type,
          (event) => {
            const point = event.changedTouches?.[0] || event;
            globalThis.__phase6TouchTrace.push({
              type,
              time: performance.now(),
              x: point?.clientX,
              y: point?.clientY,
              target: event.target.className
            });
          },
          true
        );
      globalThis.__phase6TouchRecorder = true;
    }
  });
  const client = await page.context().newCDPSession(page);
  const y = box.y + box.height / 2;
  // Dispatch a fast flick as one ordered protocol batch. Awaiting each CDP
  // acknowledgement can stretch it beyond PageFlip's 250ms swipe threshold.
  await Promise.all([
    client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width - 25, y }]
    }),
    client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: box.x + 25, y }]
    }),
    client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    })
  ]);
  await page
    .waitForFunction(
      (n) =>
        document
          .querySelector('.catalog-viewer__page-count strong')
          ?.textContent?.trim()
          .startsWith(String(n)),
      expected,
      { timeout: 5000 }
    )
    .catch(async (error) => {
      await shot(page, 'swipe-diagnostic', false);
      throw new Error(
        'Rects=' +
          JSON.stringify(
            await page
              .locator('.stf__parent,.stf__wrapper,.stf__block')
              .evaluateAll((nodes) =>
                nodes.map((n) => ({
                  class: n.className,
                  rect: n.getBoundingClientRect().toJSON()
                }))
              )
          ) +
          '; Touch trace=' +
          JSON.stringify(
            await page.evaluate(() => globalThis.__phase6TouchTrace)
          ) +
          '; Swipe expected ' +
          expected +
          '; observed ' +
          (await page.locator('.catalog-viewer__page-count').innerText()) +
          '; bounds=' +
          JSON.stringify(box) +
          '; ' +
          error.message
      );
    });
  await client.detach();
}
async function fillQuote(page) {
  for (const [field, value] of Object.entries({
    fullName: 'Local Test Person',
    phone: '2025550123',
    email: 'local-test@example.invalid',
    zip: '10001',
    details: 'Local mocked delivery test only'
  }))
    await page.locator(`[name="${field}"]`).fill(value);
}
try {
  persistent = await chromium.launchPersistentContext(
    root + '/.tools/phase6/browser-profile',
    {
      channel: 'chrome',
      headless: true,
      chromiumSandbox: true,
      ignoreDefaultArgs: [
        '--unsafely-disable-devtools-self-xss-warnings',
        '--enable-unsafe-swiftshader'
      ],
      env: {
        ...globalThis.process.env,
        TMPDIR: root + '/.tools/phase6/browser-tmp'
      }
    }
  );
  browser = persistent.browser();
  report.browser = browser.version();
  for (const [width, height] of catalogOnly
    ? []
    : [
        [1920, 1080],
        [1440, 900],
        [1280, 800],
        [768, 1024],
        [390, 844],
        [375, 812]
      ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      isMobile: width < 768,
      hasTouch: width <= 768,
      serviceWorkers: 'block'
    });
    await prepare(context);
    const page = await context.newPage();
    await record(`homepage ${width}px`, async () => {
      const response = await page.goto(origin + '/', {
        waitUntil: 'networkidle'
      });
      assert.equal(response.status(), 200);
      await settle(page);
      await noOverflow(page);
      assert.equal(
        await page.locator('h1').innerText(),
        'CONTROL\nTHE LIGHT,\nDEFINE THE\nMOMENT.'
      );
      const staticHtml = await readFile(root + '/dist/index.html', 'utf8');
      const staticH1 = staticHtml
        .match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      assert.equal(
        (await page.locator('h1').innerText()).replace(/\s+/g, ' ').trim(),
        staticH1
      );
      await page.evaluate(async () => {
        for (
          let y = 0;
          y < document.documentElement.scrollHeight;
          y += innerHeight * 0.8
        ) {
          scrollTo({ top: y, behavior: 'instant' });
          await new Promise((r) => setTimeout(r, 70));
        }
        scrollTo({ top: 0, behavior: 'instant' });
        await document.fonts.ready;
      });
      // Horizontal mobile carousels intentionally keep off-screen images lazy.
      // Bring each rendered image into its scroll container before requiring decode.
      const images = page.locator('img');
      for (let index = 0; index < (await images.count()); index++) {
        const image = images.nth(index);
        if (!(await image.isVisible())) continue;
        await image.scrollIntoViewIfNeeded();
        await page.waitForFunction(
          (index) =>
            document.images[index]?.complete &&
            document.images[index].naturalWidth > 0,
          index,
          { timeout: 20000 }
        );
      }
      const fonts = await page.evaluate(() => ({
        family: getComputedStyle(document.body).fontFamily,
        ready: document.fonts.check('400 16px Manrope')
      }));
      assert.ok(fonts.ready && fonts.family.includes('Manrope'));
      const menu = page.getByRole('button', { name: 'Open menu', exact: true });
      if (await menu.isVisible()) {
        await menu.click();
        await page
          .locator('#primary-navigation')
          .getByRole('link', { name: 'PRODUCTS', exact: true })
          .click();
        await page.waitForFunction(() => location.hash === '#collection');
        assert.equal(
          await page
            .getByRole('button', { name: 'Open menu', exact: true })
            .getAttribute('aria-expanded'),
          'false'
        );
      }
      const cards = page.locator('.category-card__trigger');
      assert.equal(await cards.count(), 6);
      const count = width === 1920 ? 6 : 1;
      for (let i = 0; i < count; i++) {
        await cards.nth(i).click();
        await page.getByRole('dialog').waitFor();
        await page.waitForFunction(
          () =>
            document.querySelector('.product-details__image')?.naturalWidth > 0
        );
        await page
          .getByRole('button', { name: 'Close product details' })
          .click();
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
      }
      await page.locator('[role="combobox"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      const before = await page.evaluate(() => ({
        y: scrollY,
        height: document.documentElement.scrollHeight
      }));
      await page.getByRole('combobox').click();
      await page.getByRole('listbox').waitFor();
      const after = await page.evaluate(() => ({
        y: scrollY,
        height: document.documentElement.scrollHeight
      }));
      assert.ok(Math.abs(before.y - after.y) < 2, 'Dropdown moved the page');
      assert.equal(before.height, after.height);
      await page.getByRole('combobox').press('Escape');
      if (width === 1920) {
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        const toggle = page.getByRole('button', {
          name: 'Tap to close the shades and turn on the lights',
          exact: true
        });
        await toggle.click();
        await page.waitForFunction(
          () => document.documentElement.dataset.theme === 'night'
        );
        await page.waitForTimeout(900);
        await shot(page, 'desktop-night-1920', false);
        await page
          .getByRole('button', {
            name: 'Tap to open the shades and switch to day mode',
            exact: true
          })
          .click();
        await page.waitForFunction(
          () => document.documentElement.dataset.theme === 'day'
        );
      }
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(250);
      await noOverflow(page);
      if ([1920, 390].includes(width)) await shot(page, 'home-' + width);
      await shifts(page, width, '/');
      report.viewportResults.push({ width, height, home: 'PASS' });
      return { width, height, font: fonts.family };
    });
    await record(`catalog ${width}px`, async () => {
      const response = await page.goto(origin + '/catalog', {
        waitUntil: 'networkidle'
      });
      assert.equal(response.status(), 200);
      await catalogReady(page);
      await noOverflow(page);
      const next = page.getByRole('button', { name: 'Next page', exact: true });
      await next.click();
      const expected = width < 768 ? 2 : 3;
      await page.waitForFunction(
        (n) =>
          document
            .querySelector('.catalog-viewer__page-count strong')
            ?.textContent?.trim()
            .startsWith(String(n)),
        expected
      );
      await page.waitForTimeout(1000);
      await page
        .getByRole('button', { name: 'Previous page', exact: true })
        .click();
      await page.waitForFunction(() =>
        document
          .querySelector('.catalog-viewer__page-count strong')
          ?.textContent?.trim()
          .startsWith('1')
      );
      await page.waitForTimeout(1000);
      if (width === 390) {
        await swipeNext(page, 2);
        await page.waitForTimeout(1000);
        await page
          .getByRole('button', { name: 'Previous page', exact: true })
          .click();
        await page.waitForFunction(() =>
          document
            .querySelector('.catalog-viewer__page-count strong')
            ?.textContent?.trim()
            .startsWith('1')
        );
        await page.waitForTimeout(1000);
      }
      if ([1920, 390].includes(width)) {
        await page
          .getByRole('button', {
            name: 'Open catalog in full screen',
            exact: true
          })
          .click();
        await page.locator('.catalog-viewer.is-fullscreen').waitFor();
        await page
          .getByRole('button', { name: 'Exit full screen', exact: true })
          .click();
        await page.waitForFunction(
          () => !document.querySelector('.catalog-viewer.is-fullscreen')
        );
      }
      await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
      assert.match(
        await page.locator('.catalog-viewer__zoom-controls').innerText(),
        /125%/
      );
      await page
        .getByRole('button', { name: 'Fit catalog to screen', exact: true })
        .click();
      if ([1920, 390].includes(width))
        await shot(page, 'catalog-' + width, false);
      await shifts(page, width, '/catalog');
      return { width, pageCount: 65 };
    });
    await context.close();
  }
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block'
  });
  await prepare(context);
  const page = await context.newPage();
  await record(
    'all 65 PDF pages render and cache survives revisits',
    async () => {
      await page.goto(origin + '/catalog');
      await catalogReady(page);
      await page.waitForTimeout(400); // Let initial sizing/reveal settle before rapid traversal.
      for (let n = 1; n <= 65; n++) {
        await page.waitForFunction(
          (n) => {
            const img = document.querySelector(
              `.catalog-flipbook__leaf img[alt="Catalog page ${n}"]`
            );
            return img?.complete && img.naturalWidth > 0;
          },
          n,
          { timeout: 20000 }
        );
        await page
          .locator(
            `.catalog-flipbook__leaf img[alt="Catalog page ${n}"]:visible`
          )
          .first()
          .waitFor({ state: 'visible', timeout: 5000 })
          .catch(async (error) => {
            await writeFile(
              out + '/catalog-render-diagnostic.json',
              JSON.stringify(
                await page.evaluate(() => ({
                  count: document.querySelector('.catalog-viewer__page-count')
                    ?.textContent,
                  host: document.querySelector('.catalog-flipbook__host')
                    ?.outerHTML,
                  leaves: [
                    ...document.querySelectorAll('.catalog-flipbook__leaf img')
                  ]
                    .slice(0, 8)
                    .map((img) => ({
                      alt: img.alt,
                      rect: img.getBoundingClientRect().toJSON(),
                      display: getComputedStyle(img).display,
                      visibility: getComputedStyle(img).visibility,
                      parent: img.parentElement?.getAttribute('style')
                    }))
                })),
                null,
                2
              )
            );
            await page.screenshot({
              path: out + '/screenshots/render-diagnostic.png'
            });
            throw error;
          });
        report.catalogPagesVisited.push(n);
        if (n < 65) {
          await page
            .getByRole('button', { name: 'Next page', exact: true })
            .click();
          await page
            .waitForFunction(
              (n) =>
                document
                  .querySelector('.catalog-viewer__page-count strong')
                  ?.textContent?.trim()
                  .startsWith(String(n)),
              n + 1,
              { timeout: 5000 }
            )
            .catch(async (error) => {
              throw new Error(
                'After PDF page ' +
                  n +
                  ': ' +
                  (await page
                    .locator('.catalog-viewer__page-count')
                    .innerText()) +
                  '; ' +
                  error.message
              );
            });
          await page.waitForTimeout(35);
        }
        if (n % 10 === 0) globalThis.console.log('Rendered catalog page ' + n);
      }
      assert.equal(
        await page
          .getByRole('button', { name: 'Next page', exact: true })
          .isDisabled(),
        true
      );
      for (let n = 64; n >= 60; n--) {
        await page
          .getByRole('button', { name: 'Previous page', exact: true })
          .click();
        await page.waitForFunction(
          (n) =>
            document
              .querySelector('.catalog-viewer__page-count strong')
              ?.textContent?.trim()
              .startsWith(String(n)),
          n
        );
        await page.waitForTimeout(35);
      }
      await page.waitForFunction(
        () =>
          document.querySelector(
            '.catalog-flipbook__leaf img[alt="Catalog page 60"]'
          )?.naturalWidth > 0
      );
      await page.waitForTimeout(500);
      await swipeNext(page, 61);
      await page.reload();
      await catalogReady(page);
      await page.goto(origin + '/catalog?page=65');
      await catalogReady(page);
      assert.ok(
        (await page.locator('.catalog-viewer__page-count strong').innerText())
          .trim()
          .startsWith('65')
      );
      await page
        .locator('.catalog-flipbook__leaf img[alt="Catalog page 65"]:visible')
        .first()
        .waitFor();
      await shot(page, 'catalog-last-page-390', false);
      return { visited: report.catalogPagesVisited.length };
    }
  );
  if (!catalogOnly) {
    await record(
      'product catalog link opens the requested PDF page',
      async () => {
        await page.goto(origin + '/#collection');
        await page.locator('.category-card__trigger').first().click();
        const link = page
          .getByRole('dialog')
          .locator('.product-details__catalog-links a')
          .first();
        const requested = Number(
          new URL(await link.getAttribute('href'), origin).searchParams.get(
            'page'
          )
        );
        await link.click();
        await catalogReady(page);
        await page.waitForFunction(
          (n) =>
            document
              .querySelector('.catalog-viewer__page-count strong')
              ?.textContent?.trim()
              .startsWith(String(n)),
          requested
        );
      }
    );
    await record(
      'legacy fragment navigation and product-to-quote interaction',
      async () => {
        await page.goto(origin + '/#products');
        await page.waitForFunction(() => location.hash === '#collection');
        await page.locator('.category-card__trigger').first().click();
        await page
          .getByRole('button', {
            name: 'GET A QUOTE FOR THIS STYLE',
            exact: true
          })
          .click();
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
        await page.waitForFunction(
          () =>
            document.querySelector('input[name="treatment"]')?.value ===
            'Lohas Shades'
        );
      }
    );
    let mode = 'success',
      calls = 0,
      release;
    await context.route('**/api/quote.php', async (route) => {
      calls++;
      const body = route.request().postDataJSON();
      assert.equal(body.email, 'local-test@example.invalid');
      assert.equal(route.request().method(), 'POST');
      if (mode === 'timeout') {
        await new Promise((resolve) => {
          release = resolve;
        });
        return route.abort('timedout').catch(() => {});
      }
      if (mode === 'failure')
        return route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'DO_NOT_DISPLAY_PRIVATE_ERROR' })
        });
      if (mode === 'false-success')
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: '{"ok":false}'
        });
      if (mode === 'invalid-json')
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: 'not-json'
        });
      await new Promise((resolve) => {
        release = resolve;
      });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true}'
      });
    });
    await record('quote validation blocks invalid submission', async () => {
      await page.goto(
        origin + '/?phase6=' + encodeURIComponent(phase) + '#quote'
      );
      await page
        .getByRole('button', { name: 'REQUEST MY FREE QUOTE', exact: true })
        .click();
      await page.locator('#quote-full-name-error').waitFor();
      assert.equal(calls, 0);
    });
    await record(
      'quote success uses mocked delivery and prevents duplicate submissions',
      async () => {
        await fillQuote(page);
        await page
          .getByRole('button', { name: 'REQUEST MY FREE QUOTE', exact: true })
          .click();
        await page.waitForFunction(
          () => document.querySelector('.quote-request__submit')?.disabled
        );
        await page.waitForTimeout(150);
        assert.equal(calls, 1);
        assert.equal(
          await page.getByText('Thank You!', { exact: true }).count(),
          0
        );
        release();
        await page.getByText('Thank You!', { exact: true }).waitFor();
        return { requests: calls };
      }
    );
    for (const scenario of ['failure', 'false-success', 'invalid-json'])
      await record('quote ' + scenario + ' never shows success', async () => {
        expectedErrors = true;
        mode = scenario;
        await page.goto(
          origin + '/?phase6=' + encodeURIComponent(phase) + '#quote'
        );
        await fillQuote(page);
        await page
          .getByRole('button', { name: 'REQUEST MY FREE QUOTE', exact: true })
          .click();
        await page.locator('.quote-request__status[role="alert"]').waitFor();
        assert.equal(
          await page.getByText('Thank You!', { exact: true }).count(),
          0
        );
        assert.ok(
          !(await page.locator('body').innerText()).includes(
            'DO_NOT_DISPLAY_PRIVATE_ERROR'
          )
        );
        expectedErrors = false;
      });
    await record(
      'quote real 30-second timeout does not report delivery',
      async () => {
        expectedErrors = true;
        mode = 'timeout';
        await page.goto(
          origin + '/?phase6=' + encodeURIComponent(phase) + '#quote'
        );
        await fillQuote(page);
        await page
          .getByRole('button', { name: 'REQUEST MY FREE QUOTE', exact: true })
          .click();
        await page
          .getByText(
            /Your request timed out and delivery could not be confirmed/
          )
          .waitFor({ timeout: 35000 });
        assert.equal(
          await page.getByText('Thank You!', { exact: true }).count(),
          0
        );
        release?.();
        expectedErrors = false;
        return { timeoutMs: 30000 };
      }
    );
    await context.close();
    await record(
      'prerendered homepage and catalog are readable without JavaScript',
      async () => {
        const context = await browser.newContext({
          javaScriptEnabled: false,
          viewport: { width: 1440, height: 900 },
          serviceWorkers: 'block'
        });
        await prepare(context);
        const p = await context.newPage();
        await p.goto(origin + '/');
        assert.match(await p.locator('h1').innerText(), /CONTROL/);
        assert.equal(
          await p.locator('.quote-request__form').isVisible(),
          false
        );
        await p.goto(origin + '/catalog');
        assert.equal(
          await p.locator('h1').innerText(),
          'Materials made to live with.'
        );
        await p
          .getByRole('link', { name: 'Open the PDF directly', exact: true })
          .waitFor();
        await context.close();
      }
    );
  } else await context.close();
} finally {
  if (persistent) await persistent.close();
  await new Promise((resolve) => proxy.close(resolve));
  report.unexpectedConsoleErrors = report.consoleErrors.filter(
    (e) => !e.expected
  );
  report.unexpectedPageErrors = report.pageErrors;
  report.summary = {
    passed: report.cases.filter((c) => c.status === 'PASS').length,
    failed: report.cases.filter((c) => c.status === 'FAIL').length,
    unexpectedConsoleErrors: report.unexpectedConsoleErrors.length,
    pageErrors: report.pageErrors.length,
    externalRequests: report.externalRequests.length,
    proxyErrors: report.proxyErrors.length,
    unexpectedFailedRequests: report.failedRequests.filter(
      (request) => !request.expected
    ).length
  };
  await writeFile(
    out +
      (catalogOnly ? '/browser-catalog-results.json' : '/browser-results.json'),
    JSON.stringify(report, null, 2) + '\n'
  );
  globalThis.console.log(JSON.stringify(report.summary));
  await exec('docker', ['stop', '--time', '2', fixture.name]).catch(() => {});
}
if (
  report.summary.failed ||
  report.summary.unexpectedConsoleErrors ||
  report.summary.pageErrors ||
  report.summary.externalRequests ||
  report.summary.proxyErrors ||
  report.summary.unexpectedFailedRequests
)
  globalThis.process.exitCode = 1;
