// Local acceptance checks for the real editor, using only synthetic API data.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname), 'Use a local development server');
const output = path.resolve('test-results/shop-create');
await mkdir(output, { recursive: true });
const bundled = chromium.executablePath();
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(bundled) ? bundled : '/opt/google/chrome/chrome');
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];

try {
  for (const width of [1440, 390, 768]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Minsk' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    try {
      await page.goto(origin + '/tests/browser/shop-editor.html?create&' + (width === 768 ? 'nonAdmin' : ''));
      if (width === 768) {
        await page.getByText('Обзор сервиса').waitFor();
        await page.getByRole('link', { name: /Проверить новые кофейни/ }).waitFor();
        assert.equal(await page.locator('a[href="/published-shops/new"],input[name="name"]').count(), 0);
        continue;
      }
      assert.equal(await page.locator('a[href^="/import"]').count(), 0);
      await page.getByRole('link', { name: 'Добавить кофейню' }).click();
      const submit = page.getByRole('button', { name: 'Создать', exact: true });
      const field = name => page.getByLabel(name, { exact: true });
      const posts = () => page.evaluate(() => window.__shopEditorFixture.requests.filter(r => r.method === 'POST' && r.path === '/api/admin/shops'));
      await submit.click();
      await page.getByText('Введите название').waitFor();
      assert.equal((await posts()).length, 0);
      await field('Название').fill('  Тестовая кофейня  ');
      await field('Город').selectOption({ label: 'Минск' });
      await field('Адрес').fill('Парковая, 10');
      await field('Описание').fill('Описание');
      if (width === 1440) await field('Кофейная волна').selectOption('4');
      await field('Широта').fill('53,9');
      await field('Долгота').fill('27.56');
      await field('Телефон').fill('+375291234567');
      await page.getByRole('button', { name: 'Specialty', exact: true }).click();
      await page.getByRole('button', { name: 'С животными' }).click();
      await page.getByText('Локальный обжарщик', { exact: true }).click();
      await page.locator('main').evaluate(el => { el.scrollTop = 0; });
      assert(await page.evaluate(() => document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth + 1));
      await page.screenshot({ path: output + '/' + width + '.png' });
      await page.evaluate(() => { window.__shopEditorFixture.failNextSave = true; });
      await submit.click();
      await page.getByText('Такая кофейня уже есть.').first().waitFor();
      assert.equal((await posts()).length, 1);
      assert.equal((await field('Название').inputValue()).trim(), 'Тестовая кофейня');
      if (width === 390) {
        await field('Указать часы работы').check();
        await field('Сразу показать в приложении').check();
        await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
      } else await submit.click();
      await page.getByRole('tab', { name: 'Фото', exact: true }).waitFor();
      const saved = await posts();
      assert.equal(saved.length, 2);
      const data = saved[1].body;
      assert.equal(data.isHidden, width !== 390);
      assert.equal(data.name, 'Тестовая кофейня');
      assert.equal(data.type, 1);
      assert.equal(data.coffeeWave, width === 1440 ? 4 : null);
      await page.waitForFunction(value => document.querySelector('select[name="coffeeWave"]')?.value === value, width === 1440 ? '4' : '');
      assert.equal(data.contacts.phoneNumber, '+375291234567');
      assert.equal(data.location.latitude, 53.9);
      assert.equal(data.location.longitude, 27.56);
      assert.equal(data.tagIds.length, 1);
      assert.equal(data.catalogs.roasterIds.length, 1);
      assert.equal(data.schedules?.length, width === 390 ? 7 : undefined);
      assert(!await page.evaluate(() => window.__shopEditorFixture.requests.some(r => r.path.startsWith('/api/admin/import') || r.path === '/api/admin/shops/new')));
    } catch (e) {
      console.error((await page.locator('body').innerText()).slice(0, 1000), errors);
      throw e;
    } finally { await context.close(); }
  }
  assert.deepEqual(errors, []);
  console.log('Admin create, conflict recovery, visibility, mobile and moderator denial passed');
} finally { await browser.close(); }
