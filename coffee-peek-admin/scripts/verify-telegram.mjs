// Local Chromium + API fixtures. No live Telegram session or production writes.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const output = 'test-results/telegram';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const id = '11111111-1111-4111-8111-111111111111';
const shopId = '22222222-2222-4222-8222-222222222222';
const actor = '33333333-3333-4333-8333-333333333333';
const base = '/api/ShopChangeRequests';
const request = {
  id, shopId, shopSlug: 'park', submittedByUserId: actor, section: 'Menu', status: 'Pending',
  createdAtUtc: '2026-12-15T12:53:00Z', menuReviewToken: 'opaque-fixture',
  payload: { menu: { items: [
    { slug: 'latte', availability: 'Present', price: 6, volumeMl: 300 },
    { slug: 'espresso', availability: 'Absent', price: null, volumeMl: null },
  ], newPhotos: [], retainedPhotoIds: [] } },
};
const drinks = [
  { slug: 'latte', nameRu: 'Латте', nameEn: 'Latte', category: 'Espresso' },
  { slug: 'espresso', nameRu: 'Эспрессо', nameEn: 'Espresso', category: 'Espresso' },
];
const writes = [], errors = [];
let role = 'Admin', conflict = true, details = 0;
const page = await browser.newPage({ viewport: { width: 360, height: 780 }, isMobile: true });
page.setDefaultTimeout(7500);
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  localStorage.setItem('admin_theme', 'dark');
  localStorage.setItem('coffeepeek-admin:logged-out', '1');
  window.events = [];
  if (!sessionStorage.getItem('fixture-no-bridge')) window.TelegramWebviewProxy = { postEvent: (type, data) => window.events.push([type, data]) };
});
await page.route('**/*', async route => {
  const req = route.request(), url = new URL(req.url());
  if (url.origin !== origin || url.pathname.startsWith('/backend/realtime/')) return route.abort();
  if (!url.pathname.startsWith('/backend/')) return route.continue();
  const api = url.pathname.slice('/backend'.length);
  const reply = (data, status = 200) => route.fulfill({ status, json: { isSuccess: status === 200, message: '', data } });
  if (api === '/api/tokens') return reply({ accessToken: ['e30', Buffer.from(JSON.stringify({
    sub: actor, email: 'staff@example.test', roles: [role], exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url'), 'fixture'].join('.') });
  if (api.startsWith(base)) {
    assert(req.headers().authorization?.startsWith('Bearer '));
    if (req.method() !== 'GET') {
      writes.push([req.method(), api, req.postDataJSON()]);
      return reply(null, conflict ? 409 : 200);
    }
    if (role === 'Moderator' && url.searchParams.get('pageSize') !== '1') assert.equal(url.searchParams.get('includeShopSlug'), 'true');
    if (api === base) return reply({ items: [request], totalItems: 1, totalPages: 1, pageSize: 8, currentPage: 1 });
    assert.equal(api, base + '/' + id);
    details++;
    return reply(request);
  }
  if (api === '/api/CoffeeShops/park') return reply({ address: { slug: 'park' }, name: 'Публичная кофейня' });
  if (role === 'Moderator' && /^\/api\/admin\/(shops|users)\//.test(api)) errors.push('Admin endpoint from Moderator: ' + api);
  if (api === '/api/admin/shops/' + shopId) return reply({ id: shopId, name: 'Кофейня у парка', location: { address: 'ул. Садовая, 12' } });
  if (api === '/api/admin/shops/' + shopId + '/menu') return reply({ menu: {
    currency: 'BYN', items: [{ ...drinks[0], price: 5, volumeMl: 300, availability: 'Present' }], photos: [],
  } });
  if (api === '/api/admin/users/' + actor + '/profile') return reply({ nickname: 'Алексей' });
  if (api === '/api/menu/drinks') return reply(drinks);
  return reply(url.searchParams.has('pageSize') ? { totalItems: 0, totalCount: 0, items: [] } : []);
});
const button = name => page.getByRole('button', { name, exact: true });
const screenshot = async name => {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert(!/11111111|22222222|33333333|opaque-fixture/.test(await page.locator('body').innerText()));
  await page.screenshot({ path: output + '/' + name + '.png', fullPage: true });
};
const login = async target => {
  await page.goto(origin + target);
  await page.locator('#admin-email').fill('staff@example.test');
  await page.locator('#admin-password').fill('fixture-only');
  assert(!JSON.stringify(await page.evaluate(() => history.state)).includes('secret-fixture'));
  await button('Войти').click();
};
const confirm = async name => {
  await button(name).click();
  await page.getByRole('alertdialog').getByRole('button', { name }).click();
};
try {
  await login('/telegram?tgWebAppStartParam=change_' + id + '#tgWebAppData=secret-fixture');
  await page.getByText('Кофейня у парка').waitFor();
  assert.deepEqual(await page.evaluate(() => window.events), [['web_app_ready', '{}'], ['web_app_expand', '{}']]);
  assert.equal(page.url(), origin + '/telegram?request=' + id);
  const price = page.getByLabel('Цена: Латте');
  await price.fill('7,555');
  assert(await button('Исправить и одобрить').isDisabled());
  await price.fill('7,50');
  assert.equal(await page.getByLabel('Цена: Эспрессо').count(), 0);
  await price.focus();
  assert(await page.evaluate(() => {
    const viewport = window.visualViewport;
    Object.defineProperty(viewport, 'height', { configurable: true, value: window.innerHeight - 250 });
    viewport.dispatchEvent(new Event('resize'));
    return document.documentElement.hasAttribute('data-admin-keyboard');
  }));
  assert(!(await page.getByRole('navigation', { name: 'Быстрые разделы' }).isVisible()));
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport, 'height');
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  assert(await page.getByRole('navigation', { name: 'Быстрые разделы' }).isVisible());
  await screenshot('menu-dark');
  await confirm('Исправить и одобрить');
  await button('Обновить заявку').waitFor();
  assert.deepEqual(writes, [['PUT', base + '/' + id + '/approve-menu', { menuReviewToken: 'opaque-fixture', prices: [{ slug: 'latte', price: 7.5 }] }]]);
  conflict = false;
  await button('Обновить заявку').click();
  await price.fill('7,50');
  await confirm('Исправить и одобрить');
  await page.getByText('Другие очереди').waitFor();
  const radar = page.getByRole('link', { name: 'Кофейный радар', exact: true });
  assert.equal(await radar.getAttribute('href'), 'https://analcoc.vercel.app/telegram');
  assert.equal(await radar.getAttribute('rel'), 'noreferrer');
  assert.equal(await radar.getAttribute('target'), null);
  assert.deepEqual(writes[0], writes[1]);
  assert.equal(await page.getByRole('navigation', { name: 'Другие очереди' }).getByRole('link', { name: 'Жалобы на чекины' }).count(), 1);
  await button('Переключить тему').click();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByText('Кофейня у парка').waitFor();
  await screenshot('queue-light');
  delete request.menuReviewToken;
  await page.getByText('Кофейня у парка').click();
  await page.getByText('В заявке:', { exact: false }).first().waitFor();
  assert.equal(await price.count(), 0);
  await button('Отклонить').click();
  await page.getByText('Укажите причину отклонения').waitFor();
  assert.equal(writes.length, 2);
  await page.getByPlaceholder('Обязателен при отклонении').fill('Уточните цену');
  await button('Отклонить').click();
  await page.getByText('Другие очереди').waitFor();
  assert.deepEqual(writes[2], ['PUT', base + '/' + id + '/status', { status: 'Rejected', comment: 'Уточните цену' }]);
  await page.getByText('Кофейня у парка').click();
  await confirm('Одобрить и применить');
  await page.getByText('Другие очереди').waitFor();
  assert.deepEqual(writes.slice(3), [['PUT', base + '/' + id + '/status', { status: 'Approved', comment: null }]]);
  const quickNav = page.getByRole('navigation', { name: 'Быстрые разделы' });
  assert(await quickNav.isVisible());
  await quickNav.getByRole('link', { name: 'Чекины', exact: true }).click();
  await page.waitForURL('**/check-ins');
  await page.reload();
  await login('/check-ins');
  await quickNav.waitFor();
  await quickNav.getByRole('button', { name: 'Ещё' }).click();
  const menu = page.getByRole('dialog', { name: 'Меню админки' });
  await menu.getByRole('link', { name: 'Правки кофеен' }).click();
  await page.waitForURL('**/shop-change-requests');
  const row = page.locator('[data-telegram-card]').first();
  await row.waitFor();
  assert.equal(await row.evaluate(node => getComputedStyle(node).display), 'grid');
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await row.evaluate(node => getComputedStyle(node).display), 'table-row');
  await page.setViewportSize({ width: 320, height: 700 });
  await quickNav.waitFor();
  await quickNav.getByRole('button', { name: 'Ещё' }).click();
  await menu.getByRole('link', { name: 'Обзор', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await quickNav.getByRole('link', { name: /^Заявки/ }).click();
  await page.waitForURL('**/telegram');
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 780 });
    await screenshot('queue-' + width);
    assert(await quickNav.isVisible());
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await quickNav.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 360, height: 780 });
  await login('/dashboard#tgWebAppPlatform=android&tgWebAppVersion=9.0&tgWebAppData=secret-fixture');
  await quickNav.waitFor();
  assert.equal(page.url(), origin + '/dashboard');
  assert.equal(await page.locator('html').getAttribute('data-admin-telegram'), '');
  assert(!JSON.stringify(await page.evaluate(() => history.state)).includes('secret-fixture'));
  await page.evaluate(() => {
    sessionStorage.removeItem('coffeepeek-admin:telegram-ui');
    sessionStorage.setItem('fixture-no-bridge', '1');
  });
  await login('/dashboard');
  await quickNav.waitFor();
  assert.equal(await page.locator('html').getAttribute('data-admin-telegram'), null);
  await page.setViewportSize({ width: 1440, height: 900 });
  await quickNav.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.evaluate(() => sessionStorage.removeItem('fixture-no-bridge'));
  role = 'Moderator';
  await login('/telegram?request=' + id);
  await page.getByText('Публичная кофейня').waitFor();
  await page.getByText('Текущая версия недоступна').waitFor();
  await page.getByText('К заявкам').click();
  await page.getByText('Публичная кофейня').waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Другие очереди' }).getByRole('link', { name: 'Жалобы на чекины' }).count(), 0);
  assert.equal(await radar.count(), 0);
  const count = details;
  role = 'Owner';
  await login('/telegram?request=' + id);
  await page.waitForURL('**/dashboard');
  assert.equal(details, count);
  assert.deepEqual(errors, []);
  console.log('Telegram entry, login, bridge, mobile dark/light, correction conflict/reload, approve/reject, owner guard passed.');
} catch (error) {
  console.error(page.url(), await page.locator('body').innerText(), errors);
  throw error;
} finally {
  await browser.close();
}
