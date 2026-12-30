// Browser regression for catalog acquisition. All API and PostHog traffic is mocked.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const webOrigin = new URL(process.env.COFFEE_WEB_ORIGIN || 'http://127.0.0.1:5173').origin;
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(webOrigin).hostname), 'Use a local Vite server, not production');
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ isSuccess: true, data }) });
const pageOf = items => ({ items, totalItems: items.length, totalPages: items.length ? 1 : 0, currentPage: 1, pageSize: 25 });
const shopAddress = { slug: 'qa_mroya', canonicalPath: '/coffee-shops/qa_mroya', revision: 1, isAlias: false };
const shop = { address: shopAddress, name: 'QA Mroya', addressLine: 'Fixture street', location: { address: 'Fixture street' }, rating: 0, checkInCount: 0, tags: [], matchingMenuItems: [], schedules: [], shopPhotos: [], checkIns: [] };
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const touches = [], sdkRequests = [], errors = [];
  let failCatalog = false;
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== webOrigin) return route.abort();
    if (url.pathname.startsWith('/test-posthog/')) { sdkRequests.push(url.pathname); return route.fulfill({ contentType: 'application/json', body: '{}' }); }
    if (!url.pathname.startsWith('/backend/')) return route.continue();
    const api = url.pathname.slice(8).toLowerCase();
    if (api.startsWith('/realtime/')) return route.abort();
    if (api === '/api/tokens') return route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
    if (api.endsWith('/attribution/capabilities')) return json(route, { analyticsEnabled: true, supportedMajorVersions: [1], guestPlatforms: ['web'] });
    if (api.endsWith('/attribution/touches')) {
      touches.push({ body: request.postDataJSON(), observer: request.headers()['x-attribution-observer'] });
      return json(route, { touchId: crypto.randomUUID(), receipt: 'qa-receipt', observerToken: 'qa-observer', receiptExpiresAtUtc: new Date(Date.now() + 86400000).toISOString(), observerTokenExpiresAtUtc: new Date(Date.now() + 3600000).toISOString() }, 201);
    }
    if (api.endsWith('/coffee-shops/search')) return failCatalog ? json(route, null, 400) : json(route, pageOf([shop]));
    if (api.endsWith('/by-slug/qa_mroya')) return json(route, { shopDto: shop });
    if (api.includes('/catalogs/')) return json(route, []);
    if (api === '/api/roasters') return json(route, []);
    if (api.endsWith('/app-downloads')) return json(route, { android: { googlePlay: { available: false }, apk: { available: false } }, ios: { appStore: { available: false } } });
    return json(route, pageOf([]));
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const catalogUrl = '/cities/minsk?utm_source=threads&utm_medium=organic_social&utm_campaign=qa_catalog&utm_content=qa_first_visit';
  await page.goto(webOrigin + catalogUrl);
  await page.getByRole('link', { name: /QA Mroya/ }).waitFor();
  await page.getByRole('button', { name: 'Принять', exact: true }).waitFor();
  assert.equal(touches.length, 0); assert.equal(sdkRequests.length, 0);
  assert.equal(await page.evaluate(async () => (await import('/src/lib/analytics.ts')).getAnalyticsIdentity()), null);
  await page.getByRole('button', { name: 'Принять', exact: true }).click();
  // Wait for the SDK (not a Touch) so the old implementation can reach its broken detail flow.
  await page.waitForFunction(async () => !!(await import('/src/lib/analytics.ts')).getAnalyticsIdentity(), undefined, { timeout: 15000 });
  await page.getByRole('link', { name: /QA Mroya/ }).click();
  await page.getByRole('heading', { name: 'QA Mroya', exact: true }).waitFor();
  await page.waitForFunction(() => !!sessionStorage.getItem('coffeepeek.attribution.v1'));
  assert.equal(touches.length, 1);
  console.log('first catalog→detail entry:', JSON.stringify(touches[0].body.entry));
  assert.deepEqual(touches[0].body.entry, { kind: 'external', landingPath: '/cities/minsk', utm: { source: 'threads', medium: 'organic_social', campaign: 'qa_catalog', content: 'qa_first_visit' } });
  const sdkId = touches[0].body.context.sdkDistinctId;
  assert.ok(sdkId);

  // Returning browser keeps identity and observer, but a new external entry has its own source.
  const returnedTouch = page.waitForResponse(response => response.url().endsWith('/attribution/touches') && response.status() === 201, { timeout: 15000 });
  await page.goto(webOrigin + '/cities/minsk?utm_source=instagram&utm_medium=organic_social&utm_campaign=qa_catalog&utm_content=qa_return');
  await page.getByRole('link', { name: /QA Mroya/ }).waitFor();
  await page.waitForFunction(() => !!sessionStorage.getItem('coffeepeek.attribution.v1'));
  // The new catalog touch must arrive even without clicking a result.
  await returnedTouch;
  assert.equal(touches.length, 2);
  assert.deepEqual(touches[1].body.entry, { kind: 'external', landingPath: '/cities/minsk', utm: { source: 'instagram', medium: 'organic_social', campaign: 'qa_catalog', content: 'qa_return' } });
  assert.equal(touches[1].body.context.sdkDistinctId, sdkId);
  assert.equal(touches[1].observer, 'qa-observer');
  await page.getByRole('link', { name: /QA Mroya/ }).click();
  await page.getByRole('heading', { name: 'QA Mroya', exact: true }).waitFor();
  await page.evaluate(async () => (await import('/src/lib/attribution.ts')).getAttribution().flush());
  assert.equal(touches.length, 2);

  // An unsuccessful catalog is not treated as an observed entry.
  failCatalog = true;
  await page.goto(webOrigin + '/cities/minsk?utm_source=telegram&utm_medium=organic_social&utm_campaign=qa_catalog');
  await page.getByRole('heading', { name: 'Не удалось загрузить кофейни.', exact: true }).waitFor();
  await page.waitForFunction(async () => !!(await import('/src/lib/analytics.ts')).getAnalyticsIdentity(), undefined, { timeout: 15000 });
  await page.evaluate(async () => (await import('/src/lib/attribution.ts')).getAttribution().flush());
  assert.equal(touches.length, 2);
  // A tracked catalog is observed without waiting for a card and wins over UTM.
  failCatalog = false;
  const trackedTouch = page.waitForResponse(response => response.url().endsWith('/attribution/touches') && response.status() === 201, { timeout: 15000 });
  await page.goto(webOrigin + '/shops?cp_link=qa_public_code_12345&utm_source=telegram');
  await page.getByRole('link', { name: /QA Mroya/ }).waitFor(); await trackedTouch;
  assert.equal(touches.length, 3);
  assert.deepEqual(touches[2].body.entry, { kind: 'tracked_link', code: 'qa_public_code_12345' });
  assert.equal(new URL(page.url()).searchParams.has('cp_link'), false);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS catalog attribution: fresh opt-in, Threads → detail, returning Instagram, no duplicate detail observations or failed catalog touches; tracked catalog precedence');
} finally { await browser.close(); }
