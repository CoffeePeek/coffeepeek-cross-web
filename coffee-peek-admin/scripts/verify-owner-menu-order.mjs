// Local owner menu UI fixture only. It never writes to the real API.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert.equal(new URL(origin).hostname, '127.0.0.1');
const output = 'test-results/owner-menu-order';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ownerId = '11111111-1111-4111-8111-111111111111';
const shopId = '33333333-3333-4333-8333-333333333333';
const shopApi = '/api/owner/coffee-shops/' + shopId;
const auth = ['e30', Buffer.from(JSON.stringify({ sub: ownerId, email: 'owner@example.test',
  roles: ['Owner'], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');

const fixture = [
  ['espresso', 'Эспрессо', 6], ['americano', 'Американо', 7], ['cappuccino', 'Капучино', 8],
  ['latte', 'Латте', 9], ['flat_white', 'Флэт уайт', 10], ['raf', 'Раф', 11],
  ['v60', 'V60 / воронка', 12], ['batch_brew', 'Батч', null],
].map(([slug, nameRu, price]) => ({ slug, nameRu, price, drinkDefinitionId: slug,
  currency: 'BYN', availability: price ? 'Present' : 'Unknown' }));
try {
  for (const [width, theme] of [[1440, 'light'], [320, 'dark']]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 400 });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    let items = structuredClone(fixture);
    let revision = 7;
    const writes = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.addInitScript(theme => localStorage.setItem('admin_theme', theme), theme);
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      const api = url.pathname.replace(/^\/backend/, '');
      const respond = data => route.fulfill({ json: { isSuccess: true, data } });
      if (api === '/api/tokens') return respond({ accessToken: auth });
      if (api === shopApi) return respond({ id: shopId, name: 'Пробная кофейня', status: 0, location: { address: 'Минск' }, photos: [] });
      if (api === shopApi + '/catalogs') return respond({ equipments: [], beans: [], roasters: [], brewMethods: [], cities: [] });
      if (api === shopApi + '/menu') {
        if (req.method() === 'PUT') {
          const body = req.postDataJSON();
          writes.push({ body, revision: req.headers()['if-match'] });
          const updates = new Map(body.items.map(item => [item.slug, item]));
          items = items.map(item => ({ ...item, ...updates.get(item.slug) }));
          const ordered = body.orderedSlugs?.map(slug => items.find(item => item.slug === slug)) ?? [];
          items = [...ordered, ...items.filter(item => !ordered.includes(item))];
          revision++;
        }
        return respond({ menu: { inputRevision: revision, items, currency: 'BYN', parseStatus: 'Ready' }, unmatched: [] });
      }
      if (/^\/(api|realtime)\//.test(api)) return route.fulfill({ status: 404, json: { isSuccess: false } });
      return route.continue();
    });

    const list = page.getByRole('list', { name: 'Напитки в меню' });
    const save = page.getByRole('button', { name: 'Сохранить меню' });
    const order = () => list.locator('li').evaluateAll(rows => rows.map(row => row.dataset.reorderId));
    await page.goto(origin + '/my-shops/' + shopId + '?section=menu');
    await list.waitFor().catch(async error => { console.error(page.url(), errors, await page.locator("body").innerText()); throw error; });
    assert.equal(await save.isEnabled(), false);
    assert.deepEqual(await order(), fixture.slice(0, -1).map(item => item.slug));

    const espresso = page.getByRole('button', { name: 'Переместить: Эспрессо' });
    if (width > 400) {
      const from = await espresso.boundingBox();
      const to = await list.locator('li').nth(1).boundingBox();
      assert(from && to);
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2, to.y + to.height - 4, { steps: 12 });
      await page.mouse.up();
    } else {
      await espresso.press('ArrowDown');
    }
    const moved = ['americano', 'espresso', ...fixture.slice(2, -1).map(item => item.slug)];
    assert.deepEqual(await order(), moved);
    assert.equal(writes.length, 0);
    await save.click();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Сохранить меню')?.disabled);
    assert.deepEqual(writes, [{ body: { items: [], orderedSlugs: moved }, revision: '7' }]);
    await page.reload();
    await list.waitFor();
    assert.deepEqual(await order(), moved);
    assert.equal(await page.getByRole('textbox', { name: 'Цена: Эспрессо' }).inputValue(), '6');

    const remove = page.getByRole('button', { name: 'Убрать: Латте' });
    assert.equal(await remove.locator('svg').count(), 1);
    assert.equal(await remove.textContent(), '');
    await remove.click();
    assert.equal(await page.getByRole('textbox', { name: 'Цена: Латте', exact: true }).count(), 0);
    assert.equal(writes.length, 1, 'Remove is a draft until save');
    await save.click();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Сохранить меню')?.disabled);
    assert.deepEqual(writes[1], { revision: '8', body: {
      items: [{ slug: 'latte', availability: 'Absent', price: null, volumeMl: null }],
      orderedSlugs: moved.filter(slug => slug !== 'latte'),
    } });
    assert.equal(await list.evaluate(node => node.scrollWidth > node.clientWidth + 1), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: output + '/' + width + '-' + theme + '.png', fullPage: true });
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('Owner menu: drag, keyboard, order-only save, reload, prices, removal and compact layout passed.');
