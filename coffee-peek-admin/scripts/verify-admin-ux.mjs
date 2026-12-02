// Local, synthetic acceptance checks. No request or mutation reaches the production API.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname), 'Use a local development server');
const output = path.resolve('test-results/admin-ux');
await mkdir(output, { recursive: true });
const bundled = chromium.executablePath();
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(bundled) ? bundled : '/opt/google/chrome/chrome');
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];
let screenshots = 0;
const contrastRatios = {};
const fixture = '/tests/browser/shop-list-search.html';
const uuid = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;

async function setup(theme, width, height = width < 1024 ? 844 : 920) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript(theme => {
    localStorage.setItem('admin_theme', theme);
    const applyTheme = () => document.documentElement?.classList.toggle('dark', theme === 'dark');
    applyTheme();
    document.addEventListener('DOMContentLoaded', applyTheme, { once: true });
  }, theme);
  // Fixtures replace fetch with synthetic responses; block any accidental remote traffic as well.
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', error => errors.push(error.message));
  return { context, page };
}

async function open(page, route, extra = {}) {
  const params = new URLSearchParams({ route, ...extra });
  await page.goto(`${origin}${fixture}?${params}`);
  await page.locator('tbody a').first().waitFor();
}

async function expectQuery(page, expected) {
  await page.waitForFunction(expected => {
    const text = document.querySelector('[data-testid="fixture-route"]')?.textContent;
    if (!text) return false;
    const query = new URL(text, location.origin).searchParams;
    return Object.entries(expected).every(([key, value]) => query.get(key) === value);
  }, expected);
}

async function expectNoOverflow(page, name) {
  const geometry = await page.evaluate(() => {
    const main = document.querySelector('main');
    return {
      viewport: document.documentElement.scrollWidth <= innerWidth + 1,
      content: !main || main.scrollWidth <= main.clientWidth + 1,
    };
  });
  assert(geometry.viewport && geometry.content, `${name}: horizontal overflow ${JSON.stringify(geometry)}`);
}

async function screenshot(page, name) {
  await expectNoOverflow(page, name);
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
  screenshots++;
}

async function contrast(locator, name, pseudo = null) {
  const ratio = await locator.evaluate((element, pseudo) => {
    // Tailwind's palette computes to oklch(), so sample CSS colors in sRGB.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const rgb = color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const sample = context.getImageData(0, 0, 1, 1).data;
      return [sample[0], sample[1], sample[2], sample[3] / 255];
    };
    let node = element;
    let background = [255, 255, 255];
    while (node) {
      const color = rgb(getComputedStyle(node).backgroundColor);
      if (color.length === 3 || color[3] === 1) { background = color; break; }
      node = node.parentElement;
    }
    const foreground = rgb(getComputedStyle(element, pseudo).color);
    const luminance = color => color.slice(0, 3).map(value => {
      value /= 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const a = luminance(foreground), b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, pseudo);
  contrastRatios[name] = Number(ratio.toFixed(2));
  assert(ratio >= 4.5, `${name}: text contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
}

async function checkNavigation(page, width) {
  const sidebar = page.locator('#admin-sidebar');
  if (width >= 1024) {
    const bounds = await sidebar.boundingBox();
    assert(bounds.x >= -1 && bounds.width >= 250 && bounds.x + bounds.width <= width, 'Expanded desktop sidebar is clipped');
    await page.locator('#admin-menu-toggle').click();
    await page.waitForFunction(() => Math.abs(document.getElementById('admin-sidebar').getBoundingClientRect().width - 64) < 1);
    for (const link of await sidebar.locator('nav a').all()) assert((await link.getAttribute('aria-label'))?.trim(), 'Icon-only navigation needs a name');
    await page.locator('#admin-menu-toggle').click();
    await page.waitForFunction(() => document.getElementById('admin-sidebar').getBoundingClientRect().width >= 250);
  } else {
    await page.waitForFunction(() => document.getElementById('admin-sidebar').getBoundingClientRect().right <= 1);
    await page.locator('#admin-menu-toggle').click();
    const close = sidebar.getByRole('button', { name: 'Закрыть меню', exact: true });
    await close.waitFor();
    const bounds = await close.boundingBox();
    assert(bounds.width >= 40 && bounds.height >= 40, 'Mobile menu close target is too small');
    await close.focus();
    await page.keyboard.press('Tab');
    assert(await sidebar.evaluate(element => element.contains(document.activeElement)), 'Menu focus left the modal drawer');
    await sidebar.evaluate(element => [...element.querySelectorAll('a[href],button:not([disabled])')].filter(node => node.getClientRects().length).at(-1).focus());
    await page.keyboard.press('Tab');
    assert(await close.evaluate(element => element === document.activeElement), 'Tab from the last menu control failed to return to Close');
    await close.focus();
    await page.keyboard.press('Shift+Tab');
    assert(await sidebar.getByRole('button', { name: 'Выйти', exact: true }).evaluate(element => element === document.activeElement), 'Shift+Tab from Close failed to wrap to the last menu control');
    await page.keyboard.press('Tab');
    assert(await close.evaluate(element => element === document.activeElement), 'Tab failed to wrap back to Close');
    await close.click();
    await page.waitForFunction(() => document.activeElement?.id === 'admin-menu-toggle');
    await page.locator('#admin-menu-toggle').click();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.id === 'admin-menu-toggle');
  }
}

async function checkFilterPanel(page, name) {
  const trigger = page.getByRole('button', { name: /^Фильтры/ });
  await contrast(trigger, `${name} filter trigger`);
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры кофеен', exact: true });
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).focus();
  await page.keyboard.press('Tab');
  assert(await dialog.evaluate(element => element.contains(document.activeElement)), 'Tab escaped the filter dialog');
  await contrast(dialog.getByRole('heading', { name: 'Фильтры кофеен' }), `${name} dialog title`);
  const bounds = await dialog.boundingBox();
  const { width, height } = page.viewportSize();
  assert(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1, `${name}: filter dialog exceeds viewport`);
  const scrollable = await dialog.locator('form').evaluate(form => [...form.querySelectorAll('*')].some(element =>
    element.scrollHeight > element.clientHeight && element.clientHeight > 100 && ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)));
  assert(scrollable, `${name}: filter form needs its own usable scroll region`);
  for (const buttonName of ['Применить фильтры', 'Сбросить фильтры', 'Отмена']) {
    const button = dialog.getByRole('button', { name: buttonName, exact: true });
    const rect = await button.boundingBox();
    assert(rect.y >= bounds.y && rect.y + rect.height <= bounds.y + bounds.height + 1, `${name}: ${buttonName} is outside the visible panel`);
  }
  await screenshot(page, `${name}-filters`);
  await dialog.getByLabel('Радиус, км', { exact: true }).fill('3');
  await dialog.getByRole('button', { name: 'Применить фильтры', exact: true }).click();
  await dialog.getByRole('alert').filter({ hasText: /широту и долготу/ }).first().waitFor();
  assert(await dialog.isVisible(), 'Invalid filters closed the dialog');
  await screenshot(page, `${name}-filters-error`);
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await trigger.focus();
  await trigger.click();
  assert.equal(await dialog.getByLabel('Радиус, км', { exact: true }).inputValue(), '', 'Cancel retained unapplied draft');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert(await trigger.evaluate(element => element === document.activeElement), 'Closing filters failed to restore focus');
}

async function flow(page, route, name) {
  const published = route === '/published-shops';
  await open(page, `${route}?page=2`);
  const sort = page.getByLabel('Сортировка', { exact: true });
  await sort.selectOption('name');
  await expectQuery(page, { sort: 'name', direction: 'asc', page: null });
  const status = published ? 'Active' : 'Pending';
  const quickCriteria = published ? { type: 'Specialty' } : { status };
  const group = page.getByRole('group', { name: published ? 'Тип заведения' : 'Статус заявок', exact: true });
  const quickButton = group.getByRole('button', { name: published ? 'Specialty' : 'На модерации', exact: true });
  await quickButton.click();
  await expectQuery(page, { ...quickCriteria, sort: 'name', direction: 'asc', page: null });
  assert.equal(await quickButton.getAttribute('aria-pressed'), 'true');
  const search = page.getByRole('searchbox', { name: 'Поиск кофеен по названию или адресу', exact: true });
  await search.fill('Минск');
  await search.press('Enter');
  await expectQuery(page, { search: 'Минск', ...quickCriteria, sort: 'name' });
  const trigger = page.getByRole('button', { name: /^Фильтры/ });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры кофеен', exact: true });
  if (published) {
    assert.equal(await dialog.getByLabel('Тип заведения', { exact: true }).count(), 0, 'Published type belongs in quick filters only');
    await dialog.getByLabel('Рабочий статус', { exact: true }).selectOption('Active');
    await expectQuery(page, { status: null, ...quickCriteria });
  }
  await dialog.getByLabel('Город', { exact: true }).selectOption(uuid(1));
  await dialog.getByLabel('Широта', { exact: true }).fill('53.9');
  await dialog.getByLabel('Долгота', { exact: true }).fill('27.56');
  await dialog.getByRole('button', { name: 'Применить фильтры', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await expectQuery(page, { ...quickCriteria, cityId: uuid(1), latitude: '53.9', longitude: '27.56', status, search: 'Минск', sort: 'name' });
  assert(await trigger.evaluate(element => element === document.activeElement), 'Apply failed to restore filter trigger focus');
  await sort.selectOption('distance');
  await expectQuery(page, { ...quickCriteria, sort: 'distance', direction: 'asc', status, search: 'Минск' });
  await page.getByRole('button', { name: 'Изменить направление сортировки', exact: true }).click();
  await expectQuery(page, { sort: 'distance', direction: 'desc' });
  await page.getByRole('button', { name: 'Очистить поиск', exact: true }).click();
  await expectQuery(page, { ...quickCriteria, search: null, cityId: uuid(1), status, sort: 'distance', direction: 'desc' });
  assert.equal(await search.inputValue(), '');
  await trigger.click();
  await dialog.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await expectQuery(page, { ...quickCriteria, cityId: null, latitude: null, longitude: null, status: published ? null : status, sort: 'createdAtUtc', direction: 'desc' });
  // Advanced reset retains quick type/moderation status and restores safe non-distance sorting.
  assert.equal(await quickButton.getAttribute('aria-pressed'), 'true');
  await screenshot(page, `${name}-applied-reset`);
  await group.getByRole('button', { name: 'Все', exact: true }).click();
  await page.getByRole('button', { name: 'Следующая страница', exact: true }).click();
  await expectQuery(page, { page: '2', type: null, status: null, sort: 'createdAtUtc' });
  await search.fill('несуществующая кофейня');
  await search.press('Enter');
  await page.getByText('Кофейни не найдены', { exact: true }).waitFor();
  await expectQuery(page, { page: null, search: 'несуществующая кофейня' });
  await screenshot(page, `${name}-empty`);
}

try {
  for (const theme of ['dark', 'light']) {
    for (const width of [320, 390, 768, 1440, 1668]) {
      const { context, page } = await setup(theme, width);
      for (const route of ['/published-shops', '/shops']) {
        const name = `${route.slice(1)}-${theme}-${width}`;
        await open(page, route);
        await contrast(page.locator('body'), `${name} body`);
        await contrast(page.getByRole('searchbox', { name: 'Поиск кофеен по названию или адресу' }), `${name} search placeholder`, '::placeholder');
        const table = await page.locator('table').boundingBox();
        assert(table.y < (width < 640 ? 650 : 450), `${name}: controls push results too far down (${table.y}px)`);
        await screenshot(page, name);
        if (route === '/published-shops') await checkNavigation(page, width);
        if (width === 390 || width === 1440) await checkFilterPanel(page, name);
      }
      if (width === 390 || width === 1440) {
        for (const route of ['/published-shops', '/shops']) await flow(page, route, `${route.slice(1)}-${theme}-${width}`);
      }
      await context.close();
    }
    const { context, page } = await setup(theme, 390);
    for (const route of ['/published-shops', '/shops']) {
      await page.goto(`${origin}${fixture}?${new URLSearchParams({ route, apiError: '1' })}`);
      await page.getByRole('alert').waitFor();
      await screenshot(page, `${route.slice(1)}-${theme}-error`);
      await page.getByRole('button', { name: /^Фильтры/ }).click();
      await page.getByRole('dialog', { name: 'Фильтры кофеен' }).waitFor();
      await page.keyboard.press('Escape');
    }
    await page.goto(`${origin}/tests/browser/dashboard-stats.html`);
    await page.getByRole('heading', { name: 'Новые показатели дашборда' }).waitFor();
    await contrast(page.getByRole('heading', { name: 'Новые показатели дашборда' }), `dashboard ${theme} title`);
    await screenshot(page, `dashboard-${theme}-390`);
    await page.goto(`${origin}/tests/browser/editorial-collections.html`);
    await page.getByRole('textbox', { name: /Название.*RU/i }).first().waitFor();
    await contrast(page.locator('body'), `editorial ${theme} body`);
    await screenshot(page, `editorial-${theme}-390`);
    await context.close();
  }
  assert.deepEqual(errors, [], 'Browser runtime errors');
  await writeFile(path.join(output, 'report.json'), JSON.stringify({ screenshots, contrastRatios, errors }, null, 2));
  console.log(`Admin UX: passed light/dark, 320/390/768/1440/1668px; ${screenshots} screenshots; filters, query state, navigation, contrast, empty/error states.`);
  console.log(`Screenshots: ${output}`);
} finally {
  await browser.close();
}
