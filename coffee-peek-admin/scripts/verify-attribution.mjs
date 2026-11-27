// Local browser fixtures only. No cloud analytics, real accounts or production writes.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const adminOrigin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
const webOrigin = process.env.COFFEE_WEB_ORIGIN || 'http://127.0.0.1:5173';
const output = path.resolve('test-results/attribution');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
const actor = '33333333-3333-4333-8333-333333333333';
const at = '2026-11-27T12:00:00Z';
const jwt = role => ['e30', Buffer.from(JSON.stringify({ sub: actor, name: 'fixture-user', email: 'fixture@example.test', roles: [role], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');
const pageOf = items => ({ items, totalItems: items.length, totalPages: items.length ? 1 : 0, currentPage: 1, pageSize: 25 });
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ isSuccess: true, data }) });

try {
  if (!process.env.ATTRIBUTION_WEB_ONLY) {
  const requests = [], errors = [];
  const publishers = [], campaigns = [], links = [];
  let failCreate = true, stalePatch = false;
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(() => localStorage.setItem('theme', 'light'));
  await context.route('**/backend/**', async route => {
    const request = route.request(), url = new URL(request.url());
    const api = url.pathname.replace(/^\/backend/, ''), method = request.method();
    const body = request.postData() ? request.postDataJSON() : undefined;
    requests.push({ api, method, body, headers: request.headers() });
    if (api.startsWith('/realtime/')) return route.abort();
    if (api === '/api/tokens') return json(route, { accessToken: jwt('Admin') });
    if (api.endsWith('/acquisition-options')) return json(route, { sources: ['instagram', 'threads'].map(code => ({ code, allowedMedia: ['organic_social'] })), media: ['organic_social'], placements: ['profile_bio', 'post'], destinationKinds: ['home', 'catalog', 'entity', 'check_in'], reporting: { linkStatsEnabled: false, downloadClicksAvailable: false } });
    for (const [resource, items] of [['publishers', publishers], ['campaigns', campaigns], ['links', links]]) {
      const root = `/api/admin/v1/acquisition-${resource}`;
      if (api === root && method === 'GET') return json(route, pageOf(items.filter(item => (!url.searchParams.get('state') || item.state === url.searchParams.get('state')) && (!url.searchParams.get('source') || (item.source || item.sourceSnapshot?.source) === url.searchParams.get('source')))));
      if (api === root && method === 'POST') {
        assert.match(request.headers()['idempotency-key'], /^[0-9a-f-]{36}$/i);
        if (resource === 'links' && failCreate) { failCreate = false; return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ isSuccess: false, message: 'Тестовая временная ошибка' }) }); }
        const item = { ...body, id: crypto.randomUUID(), state: 'active', revision: 1, createdAtUtc: at };
        if (resource === 'links') Object.assign(item, { publicUrl: 'https://coffeepeek.by/l/test_public_code_123', canonicalPath: '/shops', kind: 'marketing', trackingEnabled: true, expiresAtUtc: null, sourceSnapshot: { source: body.source, medium: body.medium, placement: body.placement, campaignId: body.campaignId || null, publisherAccountId: body.publisherAccountId || null } });
        items.push(item); return json(route, item, 201);
      }
      if (api.startsWith(root + '/') && method === 'PATCH') {
        const item = items.find(item => api.endsWith('/' + item.id)); assert.ok(item);
        if (stalePatch) { stalePatch = false; item.revision++; return route.fulfill({ status: 412, contentType: 'application/json', body: JSON.stringify({ isSuccess: false, errorCode: 'REVISION_MISMATCH' }) }); }
        assert.equal(request.headers()['if-match'], `"${item.revision}"`);
        Object.assign(item, body, { revision: item.revision + 1 }); return json(route, item);
      }
    }
    return json(route, api.includes('counts') || api.includes('stats') ? {} : pageOf([]));
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(adminOrigin + '/acquisition');
  await page.getByRole('heading', { name: 'Источники и ссылки' }).waitFor();
  await page.getByRole('button', { name: 'Профили источников', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить профиль', exact: true }).click();
  await page.getByLabel('Название профиля', { exact: true }).fill('CoffeePeek Instagram');
  await page.getByLabel('Ссылка на профиль (необязательно)', { exact: true }).fill('https://www.instagram.com/coffeepeek/');
  await page.locator('form').getByRole('button', { name: 'Добавить профиль', exact: true }).click();
  await page.getByRole('heading', { name: 'CoffeePeek Instagram' }).waitFor();
  await page.getByRole('button', { name: 'Кампании', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить кампанию', exact: true }).click();
  await page.getByLabel('Название кампании', { exact: true }).fill('Зимний запуск');
  await page.getByLabel('Код кампании', { exact: true }).fill('winter_launch');
  await page.locator('form').getByRole('button', { name: 'Добавить кампанию', exact: true }).click();
  await page.getByRole('heading', { name: 'Зимний запуск' }).waitFor();
  await page.getByRole('button', { name: 'Ссылки', exact: true }).click();
  await page.getByRole('button', { name: 'Создать ссылку', exact: true }).click();
  await page.getByLabel('Название ссылки', { exact: true }).fill('Instagram · ссылка в профиле');
  await page.getByLabel('Профиль источника', { exact: true }).selectOption(publishers[0].id);
  await page.getByLabel('Кампания', { exact: true }).selectOption(campaigns[0].id);
  await page.getByLabel('Куда ведёт ссылка', { exact: true }).selectOption('catalog');
  await page.getByLabel('Каталог', { exact: true }).selectOption('shops');
  await page.locator('form').getByRole('button', { name: 'Создать ссылку', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Тестовая временная ошибка' }).waitFor();
  await page.locator('form').getByRole('button', { name: 'Создать ссылку', exact: true }).click();
  await page.getByRole('heading', { name: 'Instagram · ссылка в профиле', exact: true }).waitFor();
  const creates = requests.filter(item => item.api.endsWith('/acquisition-links') && item.method === 'POST');
  assert.equal(creates.length, 2); assert.equal(creates[0].headers['idempotency-key'], creates[1].headers['idempotency-key']);
  assert.deepEqual(creates[1].body.destination, { kind: 'catalog', catalog: 'shops' });
  await page.getByRole('button', { name: 'Скрыть форму' }).click();
  await page.getByRole('button', { name: 'Выключить сбор', exact: true }).click();
  await page.getByRole('button', { name: 'Включить сбор', exact: true }).waitFor();
  stalePatch = true;
  await page.getByRole('button', { name: 'Включить сбор', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'другим администратором' }).waitFor();
  await page.getByRole('button', { name: 'Включить сбор', exact: true }).click();
  await page.getByRole('button', { name: 'Выключить сбор', exact: true }).waitFor();
  await page.getByText('Изменения сохранены', { exact: true }).first().waitFor({ state: 'hidden' });
  await page.screenshot({ path: path.join(output, 'admin-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#admin-menu-toggle').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.getElementById('admin-sidebar').getBoundingClientRect().right <= 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('main button, main select')].every(element => { const rect = element.getBoundingClientRect(); return !rect.width || rect.right <= innerWidth && rect.left >= 0; })));
  await page.screenshot({ path: path.join(output, 'admin-mobile.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
  const restricted = await browser.newContext();
  let forbiddenReads = 0;
  await restricted.route('**/backend/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.includes('acquisition-')) forbiddenReads++;
    if (url.pathname.endsWith('/api/tokens')) return json(route, { accessToken: jwt('Moderator') });
    return json(route, {});
  });
  const moderator = await restricted.newPage();
  await moderator.goto(adminOrigin + '/acquisition'); await moderator.waitForURL('**/dashboard');
  assert.equal(await moderator.getByRole('link', { name: 'Источники и ссылки' }).count(), 0);
  assert.equal(forbiddenReads, 0); await restricted.close();
  console.log('PASS admin: profiles, campaigns, links, retry idempotency, revision conflict, desktop and mobile');
  }

  // Use the real browser SDK, directed exclusively to a local intercepted endpoint.
  const web = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let signedIn = false, accountEnabled = true;
  const touches = [], claims = [], revocations = [], downloads = [], sdkRequests = [], webErrors = [];
  await web.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== webOrigin) return route.abort();
    if (url.pathname.startsWith('/test-posthog/')) { sdkRequests.push(url.pathname); return route.fulfill({ contentType: 'application/json', body: '{}' }); }
    if (!url.pathname.startsWith('/backend/')) return route.continue();
    const api = url.pathname.slice(8), method = request.method();
    const body = request.postData() ? request.postDataJSON() : undefined;
    if (api.startsWith('/realtime/')) return route.abort();
    if (api === '/api/tokens') {
      if (method === 'POST') signedIn = true;
      return signedIn ? json(route, { accessToken: jwt('User') }) : route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
    }
    if (api === '/api/users/me') return json(route, { userCredentialId: actor, userName: 'fixture-user', email: 'fixture@example.test', address: null, createdAtUtc: at, usernameSelectionRequired: false });
    if (api.includes('/exists')) return json(route, { exists: true });
    if (api.toLowerCase().endsWith('/analytics-preference')) { if (method === 'PUT') { assert.equal(body.accountId, actor); accountEnabled = body.enabled; } return json(route, { accountId: actor, enabled: accountEnabled, updatedAtUtc: at }); }
    if (api.endsWith('/attribution/capabilities')) return json(route, { analyticsEnabled: true, supportedMajorVersions: [1], guestPlatforms: ['web'] });
    if (api.endsWith('/attribution/touches')) { touches.push(body); return json(route, { touchId: crypto.randomUUID(), receipt: 'fixture-receipt', observerToken: 'fixture-observer', receiptExpiresAtUtc: new Date(Date.now() + 86400000).toISOString(), observerTokenExpiresAtUtc: new Date(Date.now() + 3600000).toISOString() }, 201); }
    if (api.endsWith('/attribution/claim')) { claims.push(body); return json(route, { status: 'attached' }); }
    if (api.endsWith('/attribution/observer')) { revocations.push(request.headers()); return route.fulfill({ status: 204 }); }
    if (api.endsWith('/attribution/download-intents')) { downloads.push(body); return json(route, { downloadPath: '/download/ios?handoff=fixture_handoff' }, 201); }
    if (api.endsWith('/attribution/resolve')) return json(route, { canonicalPath: '/', trackingEnabled: true });
    if (api.endsWith('/downloads') || api.includes('mobile-app')) return json(route, { android: { googlePlay: { available: true, url: 'https://play.google.com/store/apps' }, apk: { available: false } }, ios: { appStore: { available: true, url: 'https://apps.apple.com/app/test' } } });
    if (api.toLowerCase().includes('cities')) return json(route, [{ id: 'minsk', slug: 'minsk', name: 'Минск' }]);
    if (api.includes('filter-values')) return json(route, []);
    return json(route, pageOf([]));
  });
  const customer = await web.newPage(); customer.on('pageerror', error => webErrors.push(error.message));
  await customer.goto(webOrigin + '/?cp_link=fixture_public_code_123&utm_source=instagram&token_to_ignore=secret');
  await customer.getByRole('button', { name: 'Принять', exact: true }).waitFor();
  assert.equal(new URL(customer.url()).searchParams.has('cp_link'), false);
  assert.equal(touches.length, 0); assert.equal(sdkRequests.length, 0);
  await customer.getByRole('button', { name: 'Принять', exact: true }).click();
  await customer.waitForFunction(() => !!sessionStorage.getItem('coffeepeek.attribution.v1'));
  assert.equal(touches.length, 1); assert.deepEqual(touches[0].entry, { kind: 'tracked_link', code: 'fixture_public_code_123' });
  const guestId = touches[0].context.sdkDistinctId; assert.ok(guestId && guestId !== actor);
  await customer.goto(webOrigin + '/login');
  await customer.getByPlaceholder('name@example.com').fill('fixture@example.test');
  await customer.getByPlaceholder('Пароль', { exact: true }).fill('fixture-password-only');
  await customer.getByRole('button', { name: 'Войти', exact: true }).click();
  await customer.waitForFunction(() => JSON.parse(sessionStorage.getItem('coffeepeek.attribution.v1') || 'null')?.actor === '33333333-3333-4333-8333-333333333333', undefined, { timeout: 10000 });
  assert.equal(claims.length, 1); assert.equal(claims[0].receipt, 'fixture-receipt'); assert.equal(claims[0].context.sdkDistinctId, actor); assert.equal('userId' in claims[0], false);
  await customer.goto(webOrigin + '/privacy#analytics-settings');
  const revoked = customer.waitForResponse(response => response.url().endsWith('/attribution/observer') && response.request().method() === 'DELETE');
  await customer.getByRole('button', { name: 'Выключить аналитику и отозвать согласие' }).click();
  await customer.waitForFunction(() => !sessionStorage.getItem('coffeepeek.attribution.v1'));
  await revoked;
  assert.ok(revocations.length); assert.equal(revocations.at(-1)['x-attribution-observer'], 'fixture-observer'); assert.equal(revocations.at(-1).authorization, undefined);
  await customer.getByLabel('Разрешать аналитику аккаунта').click();
  await customer.waitForFunction(() => !document.querySelector('#analytics-settings input[type=checkbox]')?.checked);
  assert.equal(accountEnabled, false);
  assert.deepEqual(webErrors, []);
  signedIn = false;
  const organic = await web.newPage();
  await organic.addInitScript(() => localStorage.setItem('coffeepeek.analyticsConsent.v1', 'accepted'));
  await organic.goto(webOrigin + '/?utm_source=Google&utm_medium=organic_search&utm_campaign=winter_launch', { referer: 'https://www.google.com/search?q=private-search' });
  await organic.waitForFunction(() => !!sessionStorage.getItem('coffeepeek.attribution.v1'));
  assert.equal(touches.at(-1).entry.kind, 'external');
  assert.deepEqual(touches.at(-1).entry.utm, { source: 'google', medium: 'organic_search', campaign: 'winter_launch' });
  assert.equal(touches.at(-1).entry.referrerOrigin, 'https://www.google.com');
  assert.ok(!JSON.stringify(touches).includes('private-search'));
  await web.close();
  console.log('PASS web: no tracking before consent, one tracked entry, real SDK IDs, login claim, credential-only revocation');
} catch (error) {
  for (const [index, page] of browser.contexts().flatMap(context => context.pages()).entries()) {
    await page.screenshot({ path: path.join(output, `failure-${index}.png`), fullPage: true }).catch(() => {});
    console.error('Browser fixture failure:', page.url(), (await page.locator('body').innerText()).slice(-3500));
  }
  throw error;
} finally { await browser.close(); }
