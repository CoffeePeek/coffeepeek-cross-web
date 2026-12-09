// Runs against synthetic local data; no requests reach the production API.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const bundled = chromium.executablePath();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(bundled) ? bundled : '/opt/google/chrome/chrome'), headless: true });
const output = path.resolve('test-results/user-activity');
await mkdir(output, { recursive: true });
const errors = [];
try {
  for (const role of ['admin', 'moderator']) for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    try {
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${origin}/tests/browser/user-activity.html?role=${role}`);
      const table = page.getByRole('table', { name: 'Пользователи', exact: true });
      const rows = table.locator('tbody > tr');
      await rows.first().waitFor();
      assert.equal(await rows.count(), 20);
      const expectQuery = async expected => page.waitForFunction(expected => {
        const request = window.__userActivityFixture.requests.filter(value => value.startsWith('GET /api/admin/users?')).at(-1);
        if (!request) return false;
        const query = new URL(request.slice(4), location.origin).searchParams;
        return Object.entries(expected).every(([key, value]) => query.get(key) === value);
      }, expected);
      const sortHeader = label => table.getByRole('button', { name: new RegExp(`^${label}: сортировать`) });
      assert.equal(await page.getByLabel('Сортировать пользователей по', { exact: true }).count(), 0);
      assert.equal(await page.getByLabel('Порядок сортировки пользователей', { exact: true }).count(), 0);
      await sortHeader('Домашние чекины').click();
      await expectQuery({ sortBy: 'homeCheckIns', sortDirection: 'desc', period: 'all', page: '1' });
      assert.equal(await sortHeader('Домашние чекины').locator('..').getAttribute('aria-sort'), 'descending');
      await rows.first().locator('[aria-label="Домашние чекины: 240"]').waitFor();
      await page.getByLabel('Период действий', { exact: true }).selectOption('week');
      await expectQuery({ sortBy: 'homeCheckIns', period: 'week', page: '1' });
      await rows.first().locator('[aria-label="Домашние чекины: 80"]').waitFor();
      await page.getByLabel('Следующая страница', { exact: true }).click();
      await expectQuery({ sortBy: 'homeCheckIns', period: 'week', page: '2' });
      await rows.first().locator('[aria-label="Домашние чекины: 40"]').waitFor();
      await page.getByLabel('Период действий', { exact: true }).selectOption('month');
      await expectQuery({ sortBy: 'homeCheckIns', period: 'month', page: '1' });
      for (const [sortBy, label] of [['shopCheckIns', 'Чекины в кофейнях'], ['addedShops', 'Добавленные кофейни'], ['addedRoasters', 'Добавленные обжарщики'], ['edits', 'Правки']]) {
        await sortHeader(label).click();
        await expectQuery({ sortBy, period: 'month', page: '1' });
      }
      await sortHeader('Правки').click();
      await expectQuery({ sortBy: 'edits', period: 'month', sortDirection: 'asc', page: '1' });
      assert.equal(await sortHeader('Правки').locator('..').getAttribute('aria-sort'), 'ascending');
      await rows.first().locator('[aria-label="Правки: 0"]').waitFor();
      await page.getByLabel('Следующая страница', { exact: true }).click();
      await expectQuery({ sortBy: 'edits', period: 'month', sortDirection: 'asc', page: '2' });
      await sortHeader('Регистрация').click();
      await expectQuery({ sortBy: 'createdAtUtc', period: 'month', sortDirection: 'desc', page: '1' });
      await sortHeader('Регистрация').focus();
      await page.keyboard.press('Enter');
      await expectQuery({ sortBy: 'createdAtUtc', period: 'month', sortDirection: 'asc', page: '1' });
      await rows.first().getByRole('button', { name: /^Профиль:/ }).waitFor();
      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      assert(noOverflow, `${role}/${width}: horizontal overflow`);
      const aligned = await table.evaluate(table => {
        const headers = [...table.tHead.rows[0].cells].map(cell => cell.getBoundingClientRect());
        return [...table.tBodies[0].rows].every(row => [...row.cells].every((cell, index) => {
          const box = cell.getBoundingClientRect();
          return Math.abs(box.left - headers[index].left) < 1 && Math.abs(box.width - headers[index].width) < 1;
        }));
      });
      assert(aligned, `${role}/${width}: column alignment`);
      await page.screenshot({ path: path.join(output, `${role}-${width}.png`), fullPage: false });
      await rows.first().getByRole('button', { name: /^Профиль:/ }).click();
      await page.getByRole('dialog').getByText('Текущий месяц', { exact: true }).waitFor();
      await page.getByRole('dialog').locator('[aria-label="Добавленные обжарщики: 0"]').waitFor();
    } finally { await context.close(); }
  }
  for (const mode of ['missing', 'error']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(`${origin}/tests/browser/user-activity.html?${mode}`);
      await page.getByText(mode === 'missing' ? 'Статистика действий недоступна для части пользователей' : 'Статистика временно недоступна', { exact: true }).waitFor();
      if (mode === 'missing') assert.equal(await page.getByRole('table', { name: 'Пользователи', exact: true }).locator('tbody td[aria-label]').first().textContent(), '—');
      else assert.equal(await page.getByRole('table', { name: 'Пользователи', exact: true }).count(), 0);
    } finally { await context.close(); }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: user metrics, sortable headers and direction, aligned columns, all global sort requests, periods, pagination, missing/error states and 1440/390/320 layouts.');
} finally { await browser.close(); }
