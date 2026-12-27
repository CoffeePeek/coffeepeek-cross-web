// Local loyalty page fixture only. It never writes to the real API.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert.equal(new URL(origin).hostname, '127.0.0.1');
const output = 'test-results/owner-loyalty';
await mkdir(output, { recursive: true });
const shopId = '33333333-3333-4333-8333-333333333333';
const shopApi = '/api/owner/coffee-shops/' + shopId;
const loyaltyApi = '/api/loyalty/owner';
const auth = ['e30', Buffer.from(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111', email: 'owner@example.test',
  roles: ['Owner'], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');
const drinks = ['Эспрессо', 'Американо', 'Капучино', 'Латте', 'Флэт уайт', 'Раф с очень длинным названием и сезонным сиропом'];
const items = drinks.map((nameRu, i) => ({ slug: 'drink-' + i, drinkDefinitionId: 'drink-' + i, nameRu, availability: 'Present', price: 5 }));
const shop = { id: shopId, name: 'Пробная кофейня', publicSlug: 'fixture', status: 0, photos: [], profileRevision: 7, tagIds: [] };
const business = { businessId: 'business', shopIds: [shopId], pointIds: ['point'] };

const guests = ['card-1a2b3c', 'card-4d5e6f'];
const makeVisits = () => Array.from({ length: 23 }, (_, i) => ({
  visitId: 'visit-' + i, createdAtUtc: new Date(Date.now() - i * 5 * 3600_000).toISOString(), guestId: guests[i % 2],
  drink: { drinkId: 'drink-' + i % 6, slug: 'drink-' + i % 6, nameRu: drinks[(i + 5) % 6], nameEn: '' },
  qr: i % 2 ? 'Printed' : 'Phone', result: i === 1 ? 'Benefit' : 'Stamp', canCancel: i !== 1 && i < 8, cancellation: null,
  repeatAttemptAtUtc: i === 3 ? new Date().toISOString() : null,
}));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  await Promise.all([[1440, 'light'], [1440, 'dark'], [320, 'dark'], [390, 'light']].map(async ([width, theme]) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 400 });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    const writes = [];
    let bound = false;
    let program = null;
    const visits = makeVisits();
    page.on('pageerror', error => errors.push(error.message));
    await context.addInitScript(value => localStorage.setItem('admin_theme', value), theme);
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      const api = url.pathname.replace(/^\/backend/, '');
      const respond = data => route.fulfill({ json: { isSuccess: true, data } });
      if (api === '/api/tokens') return respond({ accessToken: auth });
      if (api === shopApi) return respond(shop);
      if (api === shopApi + '/catalogs') return respond({ tags: [], cities: [], equipments: [], beans: [], roasters: [], brewMethods: [] });
      if (api === shopApi + '/menu') return respond({ menu: { inputRevision: 1, items } });
      if (api === '/api/ShopChangeRequests/mine') return respond({ items: [] });
      if (api.startsWith(loyaltyApi)) {
        const body = req.method() === 'GET' ? null : req.postDataJSON();
        const path = api.slice(loyaltyApi.length);
        if (path.startsWith(`/shops/${shopId}/visits`)) {
          if (body) {
            const visit = visits.find(item => path.endsWith(`/${item.visitId}/cancel`));
            Object.assign(visit, { canCancel: false, cancellation: { cancelledAtUtc: new Date().toISOString(), reason: body.reason } });
            return respond(visit);
          }
          const cancelled = visits.filter(item => item.cancellation).length;
          if (path.endsWith('/summary')) return respond({ stamps: 22 - cancelled, benefits: 1, guests: 2, cancelledStamps: cancelled,
            flaggedGuests: [{ guestId: guests[1], visits: 11, repeatAttempts: 4, oftenAtLimit: true, printedQrOnly: true }] });
          const found = visits.filter(item => !url.searchParams.get('guestId') || item.guestId === url.searchParams.get('guestId'));
          const start = Number(url.searchParams.get('cursor') ?? 0);
          return respond({ items: found.slice(start, start + 20), nextCursor: found.length > start + 20 ? String(start + 20) : null });
        }
        if (!body) {
          if (path === '/businesses') return respond({ items: bound ? [business] : [], nextCursor: null });
          if (path.endsWith('/programs')) return respond({ items: program ? [program] : [], nextCursor: null });
          return respond(program);
        }
        writes.push({ path, body });
        if (path === '/businesses') { bound = true; return respond(business); }
        const revision = (program?.revision ?? -1) + 1;
        if (body.rules) program = { businessId: 'business', programId: 'program', status: 'Draft', name: body.rules.name, publishedRule: null, ...program, draft: body.rules, revision };
        else if (path.endsWith('/publish')) program = { ...program, status: program.status === 'Draft' ? 'Active' : program.status, name: program.draft.name, publishedRule: program.draft, revision };
        else program = { ...program, status: path.endsWith('/pause') ? 'Paused' : 'Active', revision };
        return respond(program);
      }
      if (/^\/(api|realtime)\//.test(api)) return route.fulfill({ status: 404, json: { isSuccess: false } });
      return route.continue();
    });

    const button = name => page.getByRole('button', { name, exact: true });
    const shot = async name => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'horizontal overflow');
      await page.screenshot({ path: `${output}/${width}-${theme}-${name}.png`, fullPage: true });
    };
    await page.goto(`${origin}/my-shops/${shopId}/loyalty`);
    await button('Включить программу').waitFor().catch(async e => { console.error(errors, await page.locator('body').innerText()); throw e; });
    await button('Включить программу').click();
    assert.equal(await page.getByText('Выберите хотя бы один напиток').count(), 2);
    await button('Выбрать все').first().click();
    await button('Выбрать все').click();
    await page.getByText('6 из 7, следующий бесплатно').waitFor();
    await shot('new');
    await button('Включить программу').click();
    await page.getByText(/^Каждый 7-й напиток бесплатно\. Программа/).waitFor();
    await button('Включить').click();
    await button('Поставить на паузу').waitFor();
    assert.deepEqual(writes.map(write => write.path), ['/businesses', '/businesses/business/programs/drafts', '/programs/program/publish']);
    assert.equal(writes[1].body.rules.threshold, 6);

    await page.getByLabel(/^Скидка на напиток/).check();
    await page.getByLabel('Скидка, %').fill('50');
    await page.getByText('6 из 7, следующий со скидкой 50%').waitFor();
    await page.getByLabel(/^Принимать печатный QR/).uncheck();
    await page.getByLabel(/^Штампы сгорают/).check();
    await shot('discount');
    await page.reload();
    await page.getByText('6 из 7, следующий бесплатно').waitFor();

    await page.getByLabel(/^Постоянная скидка/).check();
    await page.getByText('Ваша скидка 10%').waitFor();
    assert.equal(await page.getByLabel('Какой напиток по счёту с выгодой').count(), 0);
    await shot('permanent');
    await button('Применить изменения').click();
    await button('Применить').click();
    await button('Применить изменения').waitFor({ state: 'detached' });
    assert.deepEqual([program.draft.benefitKind, program.draft.threshold, program.draft.discountPercent], ['PermanentDiscount', 1, 10]);
    await button('Поставить на паузу').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Поставить на паузу' }).click();
    await button('Возобновить').waitFor();
    await shot('paused');

    const journal = page.getByRole('region', { name: 'Журнал' });
    const rows = journal.locator('li:has(time)');
    assert.equal(await rows.count(), 20);
    await journal.getByRole('button', { name: 'Показать ещё' }).click();
    await rows.nth(22).waitFor();
    await rows.first().getByRole('button', { name: /^Отменить штамп/ }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Отменить штамп' }).click();
    await dialog.getByText('Напишите причину отмены.').waitFor();
    await dialog.getByLabel('Причина отмены').fill('Гость отсканировал QR, но ничего не купил');
    await shot('cancel');
    await dialog.getByRole('button', { name: 'Отменить штамп' }).click();
    await rows.first().getByText('Штамп отменён').waitFor();
    await journal.getByText('21', { exact: true }).waitFor();
    await journal.getByRole('button', { name: /^Показать напитки/ }).click();
    await journal.getByRole('heading', { name: 'Гость 4D5E6F' }).waitFor();
    await rows.nth(10).waitFor();
    assert.equal(await rows.count(), 11);
    await journal.getByRole('button', { name: 'Показать всех' }).click();
    await rows.nth(19).waitFor();
    // The page scrolls inside the workspace, so a tall window shows the whole journal at once.
    await page.setViewportSize({ width, height: 4200 });
    await shot('journal');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(width, theme, 'ok');
  }));
} finally {
  await browser.close();
}
