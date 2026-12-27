// Local fixture only. Saves the PDF and the printed page, then reads the QR back with zbarimg and poppler.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert.equal(new URL(origin).hostname, '127.0.0.1');
const output = 'test-results/owner-qr';
await mkdir(output, { recursive: true });
const shopId = '33333333-3333-4333-8333-333333333333';
const shopApi = '/api/owner/coffee-shops/' + shopId;
const loyaltyApi = '/api/loyalty/owner';
const auth = ['e30', Buffer.from(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111', email: 'owner@example.test',
  roles: ['Owner'], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');
const link = 'https://coffeepeek.by/coffee-shops/probnaya-kofeynya-na-nezavisimosti?checkin=1&qr=AQAAAABmaXh0dXJlLWNvZGUtMTIz';
const business = { businessId: 'business', shopIds: [shopId], pointIds: ['point'] };
const rule = { threshold: 6, eligibleDrinkIds: ['a'], rewardDrinkIds: ['a'], pointIds: ['point'], benefitKind: 'FreeDrink',
  discountPercent: null, stampIntervalHours: 3, printedQrStamps: true, stampValidityDays: null };
const program = { businessId: 'business', programId: 'program', name: 'Кофе', status: 'Active', revision: 1, draft: { ...rule, name: 'Кофе' }, publishedRule: rule };
const baristas = () => [
  { id: 'one', userName: 'anna', profilePath: '/users/anna', status: 'Active', sinceUtc: '2026-12-20T10:00:00Z', expiresAtUtc: null },
  { id: 'two', userName: 'Константин_Константинопольский', profilePath: '/users/k', status: 'Invited', sinceUtc: '2026-12-26T10:00:00Z', expiresAtUtc: '2027-01-02T10:00:00Z' },
  { id: 'three', userName: 'ivan', profilePath: '/users/ivan', status: 'Expired', sinceUtc: '2026-12-01T10:00:00Z', expiresAtUtc: '2026-12-08T10:00:00Z' }];
const points = { A4: [595, 842], A5: [420, 595], A6: [298, 420] };

function check(pdf, size, label) {
  const info = execFileSync('pdfinfo', [pdf], { encoding: 'utf8' });
  assert.match(info, /Pages:\s+1\n/, `${label}: one page`);
  const [width, height] = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info).slice(1).map(Number);
  assert.ok(Math.abs(width - points[size][0]) < 2 && Math.abs(height - points[size][1]) < 2, `${label}: ${width} x ${height}`);
  // 100 dpi stands for a poor office printer.
  execFileSync('pdftoppm', ['-r', '100', '-png', '-singlefile', pdf, pdf.replace('.pdf', '')]);
  assert.equal(execFileSync('zbarimg', ['-q', '--raw', pdf.replace('.pdf', '.png')], { encoding: 'utf8' }).trim(), link, label);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  await Promise.all([[1440, 'light', 'Пробная кофейня', true], [390, 'dark', 'Кофейня с очень длинным названием на проспекте Независимости', true],
    [320, 'light', 'Зерно', false]].map(async ([width, theme, shopName, active]) => {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    let staff = baristas();
    page.on('pageerror', error => errors.push(error.message));
    await context.addInitScript(value => localStorage.setItem('admin_theme', value), theme);
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return route.continue();
      if (url.origin !== origin) return route.abort();
      const api = url.pathname.replace(/^\/backend/, '');
      const respond = data => route.fulfill({ json: { isSuccess: true, data } });
      if (api === '/api/tokens') return respond({ accessToken: auth });
      if (api === shopApi) return respond({ id: shopId, name: shopName, publicSlug: 'fixture', status: 0, photos: [], profileRevision: 7, tagIds: [] });
      if (api === shopApi + '/catalogs') return respond({ tags: [], cities: [], equipments: [], beans: [], roasters: [], brewMethods: [] });
      if (api === `${loyaltyApi}/shops/${shopId}/printed-qr`) return respond({ shopId, shopName, url: link });
      if (api === `${loyaltyApi}/shops/${shopId}/baristas`) {
        if (route.request().method() === 'GET') return respond(staff);
        const { userName } = route.request().postDataJSON();
        if (userName === 'nobody') return route.fulfill({ status: 404, json: { isSuccess: false, message: 'No user with this username.', errorCode: 'USER_NOT_FOUND' } });
        const added = { id: userName, userName, profilePath: '/users/' + userName, status: 'Invited', sinceUtc: '2026-12-27T10:00:00Z', expiresAtUtc: '2027-01-03T10:00:00Z' };
        staff = [...staff, added];
        return respond(added);
      }
      if (api.endsWith('/baristas/one/remove')) return respond(staff = staff.filter(item => item.id !== 'one'));
      if (api === `${loyaltyApi}/businesses`) return respond({ items: active ? [business] : [], nextCursor: null });
      if (api.endsWith('/programs')) return respond({ items: [program], nextCursor: null });
      if (api.startsWith(loyaltyApi)) return respond(program);
      if (/^\/(api|realtime)\//.test(api)) return route.fulfill({ status: 404, json: { isSuccess: false } });
      return route.continue();
    });

    await page.goto(`${origin}/my-shops/${shopId}?section=qr`);
    const download = page.getByRole('button', { name: 'Скачать PDF' });
    await download.waitFor().catch(async e => { console.error(errors, await page.locator('body').innerText()); throw e; });
    assert.equal(await page.getByLabel(/^Написать о выгоде/).count(), active ? 1 : 0);
    for (const size of ['A4', 'A5', 'A6']) {
      await page.getByRole('radio', { name: new RegExp('^' + size) }).check();
      await page.getByRole('img', { name: new RegExp(`^Лист ${size}`) }).waitFor();
      const name = `${output}/${width}-${size}`;
      const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
      assert.equal(file.suggestedFilename(), `QR-fixture-${size}.pdf`);
      await file.saveAs(`${name}-file.pdf`);
      check(`${name}-file.pdf`, size, `${width} ${size} file`);
      await page.pdf({ path: `${name}-print.pdf`, preferCSSPageSize: true });
      check(`${name}-print.pdf`, size, `${width} ${size} print`);
    }
    if (active) {
      const name = page.getByLabel('Имя пользователя в CoffeePeek');
      await name.fill('nobody');
      await name.press('Enter');
      await page.getByText('Такого пользователя нет').waitFor();
      await name.fill('maria');
      await page.getByRole('button', { name: 'Пригласить' }).click();
      await page.getByText('Приглашение ждёт maria').waitFor();
      await page.getByRole('button', { name: 'Убрать: anna' }).click();
      await page.getByRole('alertdialog').screenshot({ path: `${output}/${width}-remove.png` });
      await page.getByRole('button', { name: 'Убрать', exact: true }).click();
      await page.getByRole('button', { name: 'Убрать: anna' }).waitFor({ state: 'detached' });
      await page.getByRole('button', { name: 'Убрать: maria' }).waitFor();
    } else await page.getByText('сначала сохраните программу лояльности').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'horizontal overflow');
    await page.setViewportSize({ width, height: width < 400 ? 2400 : 1500 });
    await page.screenshot({ path: `${output}/${width}-${theme}.png` });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(width, theme, 'ok');
  }));
} finally {
  await browser.close();
}
