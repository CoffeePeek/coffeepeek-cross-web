// Local owner features UI fixture only. It never writes to the real API.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert.equal(new URL(origin).hostname, '127.0.0.1');
const output = 'test-results/owner-features';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ownerId = '11111111-1111-4111-8111-111111111111';
const shopId = '33333333-3333-4333-8333-333333333333';
const shopApi = '/api/owner/coffee-shops/' + shopId;
const auth = ['e30', Buffer.from(JSON.stringify({ sub: ownerId, email: 'owner@example.test',
  roles: ['Owner'], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');
const tags = [
  ['to_go', 'С собой'], ['breakfasts', 'Завтраки'], ['plant-based-milk', 'Растительное молоко'],
  ['pet_friendly', 'С животными'], ['decaf', 'Decaf'], ['bakery', 'Пекарня'],
  ['outside-seating', 'Летка'], ['beans-for-sale', 'Зерно на продажу'], ['roastery', 'Обжарка'],
  ['laptop_friendly', 'Ноутбук'], ['vegan', 'Vegan'], ['confectionery', 'Кондитерская'],
  ['gluten-free', 'Gluten free'], ['specialty', 'Specialty'],
].map(([slug, name], i) => ({ id: 'tag-' + i, slug, name, policy: slug === 'specialty' ? 'Editorial' : 'Factual' }));
const scope = tags.filter(t => t.policy === 'Factual').map(t => t.id);
try {
  for (const [width, theme] of [[1440, 'light'], [320, 'dark']]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 400 });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    const shop = { id: shopId, name: 'Пробная кофейня', publicSlug: 'fixture', status: 0,
      photos: [], profileRevision: 7, priceRange: 2, coffeeWave: 3, tagIds: ['tag-0'] };
    let proposal;
    let conflict = false;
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
      if (api === shopApi) {
        if (req.method() === 'PUT') {
          const body = req.postDataJSON();
          writes.push({ body, revision: req.headers()['if-match'] });
          shop.tagIds = body.factualTagIds ?? shop.tagIds;
          shop.profileRevision++;
        }
        return respond(shop);
      }
      if (api === shopApi + '/catalogs') return respond({ tags, cities: [], equipments: [], beans: [], roasters: [], brewMethods: [] });
      if (api === '/api/ShopChangeRequests/mine') return respond({ items: proposal ? [proposal] : [] });
      if (api === '/api/ShopChangeRequests/owner-editorial/' + shopId) {
        if (conflict) return route.fulfill({ status: 409, json: { isSuccess: false, message: 'Conflict' } });
        const ownerEditorial = req.postDataJSON();
        writes.push(ownerEditorial);
        proposal = { id: 'request', status: 'Pending', payload: { ownerEditorial } };
        return respond(proposal);
      }
      if (/^\/(api|realtime)\//.test(api)) return route.fulfill({ status: 404, json: { isSuccess: false } });
      return route.continue();
    });

    await page.goto(origin + '/my-shops/' + shopId);
    const card = page.getByRole('heading', { name: 'Цена и особенности' }).locator('..');
    const wave = card.locator('#owner-wave:enabled');
    const button = name => page.getByRole('button', { name, exact: true });
    const save = button('Сохранить карточку');
    const submit = button('Отправить на модерацию');
    await wave.waitFor().catch(async e => { console.error(errors, await page.locator('body').innerText()); throw e; });
    assert.equal(await card.getByText(/^На карточке:/).count(), 0);
    assert.equal(await submit.count(), 0);
    const select = await wave.boundingBox();
    const arrow = await card.locator('#owner-wave + svg').boundingBox();
    assert(select && arrow && arrow.x > select.x && arrow.x + arrow.width < select.x + select.width &&
      arrow.y > select.y && arrow.y + arrow.height < select.y + select.height);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await card.screenshot({ path: output + '/' + width + '-' + theme + '.png' });
    await button('Капучино больше 8').click();
    assert.equal(await save.isEnabled(), true);
    await button('Капучино за 8').click();
    assert.equal(await save.isEnabled(), false);
    await button('Завтраки').click();
    await button('Растительное молоко').click();
    assert.equal(await submit.count(), 0);
    await wave.selectOption('4');
    await button('Specialty').click();
    await save.click();
    await page.getByText('Изменения сохранены', { exact: true }).waitFor();
    assert.equal(await save.isEnabled(), false);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].revision, '7');
    assert.deepEqual(writes[0].body.factualTagIds, ['tag-0', 'tag-1', 'tag-2']);
    assert.deepEqual(writes[0].body.factualTagScopeIds, scope);
    assert(!('coffeeWave' in writes[0].body));
    await submit.click();
    await card.getByText('На модерации').waitFor();
    assert.deepEqual(writes[1], { baseline: { coffeeWave: 3, tagIds: [] }, proposed: { coffeeWave: 4, tagIds: ['tag-13'] } });
    assert.equal(writes.length, 2);
    proposal.status = 'Approved';
    await page.reload();
    await card.getByText('Одобрено · карточка отличается').waitFor();
    await card.getByText(/^Запрошено: 4-я волна/).waitFor();
    shop.coffeeWave = 4;
    shop.tagIds.push('tag-13');
    await page.reload();
    await card.getByText('Одобрено', { exact: true }).waitFor();
    assert.equal(await card.getByText(/^На карточке:/).count(), 0);
    proposal.status = 'Rejected';
    proposal.rejectionReason = 'Уточните данные';
    await page.reload();
    await card.getByText('Причина: Уточните данные').waitFor();
    await page.getByLabel('Название', { exact: true }).fill('Другое название');
    await save.click();
    await page.getByText('Изменения сохранены', { exact: true }).waitFor();
    assert.equal(await save.isEnabled(), false);
    assert(!('factualTagIds' in writes[2].body || 'factualTagScopeIds' in writes[2].body));
    conflict = true;
    await wave.selectOption('2');
    await submit.click();
    await card.getByText(/^Карточка уже изменилась/).waitFor();
    assert.equal(await submit.isEnabled(), false);
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('Owner features: compact layout, tag policy, independent writes, pending, approved and rejected passed.');
