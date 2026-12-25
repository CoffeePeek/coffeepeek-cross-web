// Local acceptance checks for the real editor, using only synthetic API data.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname), 'Use a local development server');
const output = path.resolve('test-results/shop-editor');
await mkdir(output, { recursive: true });
const bundled = chromium.executablePath();
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(bundled) ? bundled : '/opt/google/chrome/chrome');
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];
const measurements = [];
const toolbarMeasurements = [];
let screenshots = 0;
const uuid = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const base = `/api/admin/shops/${uuid(100)}`;
const source = `/api/moderationshops/${uuid(200)}`;

async function setup(theme, width, extra = {}, timezoneId = 'Europe/Minsk') {
  const context = await browser.newContext({ viewport: { width, height: width < 640 ? 844 : 1000 }, timezoneId, hasTouch: width < 640 });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/tests/browser/shop-editor.html?${new URLSearchParams({ theme, ...extra })}`);
  await page.getByLabel('Название', { exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('input[name="name"]')?.value === 'Кофейня у парка');
  return { context, page };
}

const tab = (page, name) => page.getByRole('tab', { name, exact: true });
async function selectTab(page, name) {
  await tab(page, name).click();
  assert.equal(await tab(page, name).getAttribute('aria-selected'), 'true');
}
const requests = page => page.evaluate(() => window.__shopEditorFixture.requests);
async function requestCount(page, method, url) {
  return (await requests(page)).filter(request => request.method === method && request.path === url).length;
}
async function lastWrite(page, url, method = 'PUT') {
  await page.waitForFunction(({ url, method }) => window.__shopEditorFixture.requests.some(request => request.path === url && request.method === method), { url, method });
  return (await requests(page)).filter(request => request.method === method && request.path === url).at(-1);
}
async function expectNoOverflow(page, name) {
  const geometry = await page.evaluate(() => {
    const main = document.querySelector('main');
    return { document: document.documentElement.scrollWidth <= innerWidth + 1, main: main.scrollWidth <= main.clientWidth + 1 };
  });
  assert(geometry.document && geometry.main, `${name}: horizontal overflow ${JSON.stringify(geometry)}`);
}
async function screenshot(page, name) {
  await expectNoOverflow(page, name);
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
  screenshots++;
}
async function assertToolbarAligned(page, phase) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const reading = await page.evaluate(() => {
    const main = document.querySelector('main');
    const toolbar = document.querySelector('[data-shop-editor-toolbar]');
    const header = document.querySelector('header');
    if (!toolbar) return { missing: true };
    const bar = toolbar.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');
    context.fillStyle = getComputedStyle(toolbar).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    const hit = document.elementFromPoint((bar.left + bar.right) / 2, bar.top + 2);
    return {
      scrollTop: main.scrollTop, mainTop: main.getBoundingClientRect().top,
      headerBottom: header.getBoundingClientRect().bottom,
      top: bar.top, bottom: bar.bottom, alpha: context.getImageData(0, 0, 1, 1).data[3],
      ownsTopEdge: !!hit && toolbar.contains(hit),
    };
  });
  toolbarMeasurements.push({ phase, ...reading });
  assert(!reading.missing, `${phase}: missing editor toolbar`);
  assert(Math.abs(reading.top - reading.mainTop) <= 1 && Math.abs(reading.top - reading.headerBottom) <= 1,
    `${phase}: toolbar floats below or overlaps the global header ${JSON.stringify(reading)}`);
  assert.equal(reading.alpha, 255, `${phase}: scrolled fields can show through the toolbar`);
  assert(reading.ownsTopEdge, `${phase}: form content overlaps the toolbar edge`);
}
async function pasteImage(page) {
  await page.evaluate(() => {
    const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='), value => value.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], 'clipboard.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
  });
}

async function initialView(page, theme, width) {
  const name = `${theme}-${width}`;
  const tabs = page.getByRole('tablist', { name: 'Разделы кофейни' });
  assert.equal(await tabs.getByRole('tab').count(), 5);
  assert.equal(await tabs.getByRole('tab', { name: 'Полка зерна' }).count(), 1);
  assert.equal(await page.getByRole('heading', { name: 'Владелец бизнеса', exact: true }).isVisible(), false, 'Owner administration is visible on the routine card');
  assert.equal(await page.getByRole('heading', { name: 'Меню', exact: true }).isVisible(), false, 'Menu editor is visible on the routine card');
  assert.equal(await requestCount(page, 'GET', source), 0, 'Source submission should load when Management is activated');
  assert.equal(await page.locator('main details, main summary').count(), 0, 'Editor fields must not be hidden in collapsible sections');
  for (const section of ['Контакты', 'Координаты', 'Расписание', 'Оборудование и ассортимент', 'Публикация', 'Теги']) {
    assert(await page.getByRole('heading', { name: section, exact: true }).isVisible(), `${section} is not rendered immediately`);
  }
  for (const field of ['Телефон', 'Email', 'Сайт', 'Instagram', 'Широта', 'Долгота', 'Открытие, Понедельник', 'Поиск: Оборудование']) {
    assert(await page.getByLabel(field, { exact: true }).isVisible(), `${field} requires an extra click`);
  }
  assert(await page.getByRole('button', { name: 'Сохранить теги', exact: true }).isVisible(), 'Tags require an extra click');
  const save = page.getByRole('button', { name: 'Сохранить карточку', exact: true });
  const before = await save.boundingBox();
  assert(before.y >= 0 && before.y + before.height <= page.viewportSize().height, 'Primary save is not initially reachable');
  measurements.push({ theme, width, ...(await page.locator('main').evaluate(element => ({ height: element.scrollHeight, viewportHeight: element.clientHeight }))) });
  await assertToolbarAligned(page, `${name}-initial`);
  await screenshot(page, `card-${name}`);
  for (const fraction of [0, 0.5, 1]) {
    await page.locator('main').evaluate((element, value) => { element.scrollTop = (element.scrollHeight - element.clientHeight) * value; }, fraction);
    await assertToolbarAligned(page, `${name}-scroll-${fraction}`);
    if (fraction === 0.5) await screenshot(page, `toolbar-scrolled-${name}`);
  }
  const after = await save.boundingBox();
  assert(after.y >= 0 && after.y + after.height <= page.viewportSize().height, 'Primary save scrolled out of view');
  await page.getByLabel('Instagram', { exact: true }).focus();
  await assertToolbarAligned(page, `${name}-field-focus`);
  await page.locator('main').evaluate(element => { element.scrollTop = 0; });
  await tab(page, 'Карточка').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await tab(page, 'Фото').getAttribute('aria-selected'), 'true', 'Tab arrow key did not select Photos');
  await page.keyboard.press('End');
  assert.equal(await tab(page, 'Управление').getAttribute('aria-selected'), 'true', 'End did not select Management');
  await page.getByRole('heading', { name: 'Заявка на кофейню', exact: true }).waitFor();
  await page.getByText('Автор тестовой заявки', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Показать профиль', exact: true }).count(), 0, 'Author profile must be visible without expanding');
  assert.equal(await requestCount(page, 'GET', source), 1, 'First Management activation should request the source submission');
  await page.keyboard.press('Home');
  assert.equal(await tab(page, 'Карточка').getAttribute('aria-selected'), 'true', 'Home did not select Card');
  await assertToolbarAligned(page, `${name}-tab-switch`);
  await page.getByRole('heading', { name: 'Контакты', exact: true }).evaluate(element => element.scrollIntoView({ block: 'center' }));
  await screenshot(page, `contacts-${name}`);
  await page.getByRole('heading', { name: 'Расписание', exact: true }).evaluate(element => element.scrollIntoView({ block: 'center' }));
  assert.equal(await page.getByRole('slider').count(), 14, 'Each weekday needs exactly two time handles');
  await screenshot(page, `schedule-${name}`);
  for (const selected of ['Фото', 'Меню', 'Управление']) {
    await selectTab(page, selected);
    await screenshot(page, `${selected === 'Фото' ? 'photos' : selected === 'Меню' ? 'menu' : 'management'}-${name}`);
  }
  await selectTab(page, 'Карточка');
}

async function editFlow(page) {
  const name = page.getByLabel('Название', { exact: true });
  await name.fill('Кофейня у парка — черновик');
  const equipmentSearch = page.getByLabel('Поиск: Оборудование', { exact: true });
  await equipmentSearch.fill('La');
  await equipmentSearch.press('Enter');
  assert.equal(await requestCount(page, 'PUT', base), 0, 'Catalog search submitted the whole cafe form');
  await pasteImage(page);
  await page.waitForTimeout(100);
  assert.equal(await requestCount(page, 'POST', '/api/photos/menu'), 0, 'Hidden menu intercepted an image paste');
  await selectTab(page, 'Меню');
  const espresso = page.getByLabel('Цена Эспрессо', { exact: true });
  await espresso.fill('5,75');
  await selectTab(page, 'Фото');
  const rows = page.locator('main ol li:visible');
  await rows.filter({ hasText: 'interior.png' }).dragTo(rows.filter({ hasText: 'terrace.png' }));
  assert.match(await rows.first().innerText(), /coffee.png/);
  await selectTab(page, 'Карточка');
  assert.equal(await name.inputValue(), 'Кофейня у парка — черновик');
  await selectTab(page, 'Меню');
  assert.equal(await espresso.inputValue(), '5,75', 'Menu price draft was lost between tabs');
  await page.getByRole('button', { name: 'Сохранить меню', exact: true }).click();
  const menuWrite = await lastWrite(page, `${base}/menu`);
  assert.equal(menuWrite.body.items.find(item => item.slug === 'espresso').price, 5.75);
  assert.equal(await requestCount(page, 'PUT', base), 0, 'Menu save also wrote the cafe form');
  await selectTab(page, 'Фото');
  assert.match(await rows.first().innerText(), /coffee.png/, 'Photo order draft was lost between tabs');
  await selectTab(page, 'Карточка');
  assert.equal(await name.inputValue(), 'Кофейня у парка — черновик');
  await page.getByRole('button', { name: 'С собой', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить теги', exact: true }).click();
  const tagsWrite = await lastWrite(page, `${base}/tags`);
  assert.deepEqual([...tagsWrite.body.tagIds].sort(), [uuid(51), uuid(52), uuid(53)], 'Tags must replace the full selected set');
  assert.equal(await requestCount(page, 'PUT', base), 0, 'Tag save also wrote the cafe form');
  const email = page.getByLabel('Email', { exact: true });
  await email.fill('невалидный email');
  await page.getByRole('button', { name: 'Сохранить карточку', exact: true }).click();
  await page.getByText('Некорректный email', { exact: true }).waitFor();
  assert(await email.isVisible(), 'Invalid contact is not visible');
  assert(await email.evaluate(element => document.activeElement === element), 'Invalid contact did not receive focus');
  assert.equal(await requestCount(page, 'PUT', base), 0, 'Invalid form reached the API');
  await email.fill('updated@example.test');
  await page.evaluate(() => { window.__shopEditorFixture.failNextSave = true; });
  await page.getByRole('button', { name: 'Сохранить карточку', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Тестовая ошибка сохранения' }).first().waitFor();
  assert.equal(await name.inputValue(), 'Кофейня у парка — черновик', 'Failed save lost the cafe draft');
  await page.getByRole('button', { name: 'Сохранить карточку', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Кофейня обновлена' }).waitFor();
  const mainWrite = await lastWrite(page, base);
  assert.equal(mainWrite.body.name, 'Кофейня у парка — черновик');
  assert.equal(mainWrite.body.contacts.email, 'updated@example.test');
  assert(!('tagIds' in mainWrite.body) && !('coffeeFocus' in mainWrite.body), 'Main save misrepresents independent tag/type scopes');
  await selectTab(page, 'Фото');
  const sourceFilter = page.getByLabel('Источник фото');
  await sourceFilter.selectOption('yandex');
  const imports = page.getByRole('region', {name:'Импорт из Яндекс Карт'});
  await imports.getByText('Яндекс Карты', {exact:true}).waitFor();
  assert.match(await imports.innerText(), new RegExp(uuid(602)));
  assert.match(await imports.innerText(), /Не допущено к показу/);
  assert.equal(await rows.first().isVisible(), false, 'Yandex filter must hide permanent photos');
  await sourceFilter.selectOption('gallery');
  assert.equal(await imports.isVisible(), false, 'Gallery filter must hide imported assets');
  assert.match(await rows.first().innerText(), /coffee.png/, 'An unrelated successful card save overwrote the unsaved photo order');
  await page.getByRole('button', { name: 'Сохранить порядок', exact: true }).click();
  const photoWrite = await lastWrite(page, `${base}/photos/order`);
  assert.deepEqual(photoWrite.body.photoIds, [uuid(302), uuid(303), uuid(301)]);
  assert.equal(await requestCount(page, 'GET', source), 0, 'Source loaded before the Management tab was opened');
  await selectTab(page, 'Управление');
  await page.getByRole('heading', { name: 'Заявка на кофейню', exact: true }).waitFor();
  assert.equal(await requestCount(page, 'GET', source), 1);
  await page.getByRole('heading', { name: 'Владелец бизнеса', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Скрыть из приложения', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Отмена', exact: true }).click();
  assert.equal(await requestCount(page, 'PATCH', `${base}/visibility`), 0, 'Cancel changed visibility');
  await page.getByRole('button', { name: 'Скрыть из приложения', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Скрыть', exact: true }).click();
  await lastWrite(page, `${base}/visibility`, 'PATCH');
  await page.getByRole('button', { name: 'Показать в приложении', exact: true }).waitFor();
  await screenshot(page, 'management-edited-dark-1440');
  await selectTab(page, 'Меню');
  await espresso.fill('6,25');
  await pasteImage(page);
  await page.waitForFunction(() => window.__shopEditorFixture.requests.some(request => request.path === '/api/photos/menu' && request.method === 'POST'));
  await page.getByRole('img', { name: 'Фото меню 1', exact: true }).waitFor();
  assert.equal(await espresso.inputValue(), '6,25', 'An identical server menu-item refresh after photo upload overwrote a price draft');
}

async function menuErrors() {
  const { context, page } = await setup('light', 390, { menuError: '1' });
  await selectTab(page, 'Меню');
  await page.getByText('Не удалось загрузить меню.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Загрузить фото меню', exact: true }).count(), 0, 'Failed initial menu load appeared writable');
  await pasteImage(page);
  await page.waitForTimeout(100);
  assert.equal(await requestCount(page, 'POST', '/api/photos/menu'), 0, 'Failed menu load accepted clipboard uploads');
  await screenshot(page, 'menu-initial-error-light-390');
  await page.evaluate(() => { window.__shopEditorFixture.failMenuGet = false; });
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  const espresso = page.getByLabel('Цена Эспрессо', { exact: true });
  await espresso.waitFor();
  await espresso.fill('8,25');
  await page.evaluate(() => {
    window.__shopEditorFixture.failMenuGet = true;
    return window.__shopEditorFixture.refetchMenu();
  });
  await page.getByText('Не удалось обновить меню. Показаны последние загруженные данные.', { exact: true }).waitFor();
  assert.equal(await espresso.inputValue(), '8,25', 'Cached-menu refetch failure lost the price draft');
  await page.evaluate(() => { window.__shopEditorFixture.failMenuGet = false; });
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await page.getByText('Не удалось обновить меню. Показаны последние загруженные данные.', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await espresso.inputValue(), '8,25', 'Menu retry discarded the draft');
  await context.close();

  const empty = await setup('dark', 390, { emptyMenu: '1' });
  await selectTab(empty.page, 'Меню');
  await empty.page.getByText('Меню пока не собрали', { exact: true }).waitFor();
  assert(await empty.page.getByRole('button', { name: 'Загрузить фото меню', exact: true }).isVisible(), 'A successful empty menu response should allow adding photos');
  await screenshot(empty.page, 'menu-empty-dark-390');
  await empty.context.close();
}

async function saveSchedule(page) {
  const count = await requestCount(page, 'PUT', base);
  await page.getByRole('button', { name: 'Сохранить карточку', exact: true }).click();
  await page.waitForFunction(({ base, count }) => window.__shopEditorFixture.requests.filter(request => request.path === base && request.method === 'PUT').length > count, { base, count });
  return (await lastWrite(page, base)).body.schedules;
}

async function timeRangeFlow() {
  const { context, page } = await setup('dark', 1440, { preciseSchedule: '1' });
  const opening = page.getByRole('slider', { name: 'Время открытия, Понедельник', exact: true });
  const closing = page.getByRole('slider', { name: 'Время закрытия, Понедельник', exact: true });
  const openInput = page.getByLabel('Открытие, Понедельник', { exact: true });
  const closeInput = page.getByLabel('Закрытие, Понедельник', { exact: true });
  const closed = page.getByLabel('Выходной, Понедельник', { exact: true });
  const track = page.locator('[data-time-range-track]').first();
  const value = async slider => Number(await slider.getAttribute('aria-valuenow'));
  await opening.waitFor();
  assert.equal(await openInput.inputValue(), '08:17');
  assert.equal(await closeInput.inputValue(), '22:43');
  assert.equal(await value(opening), 497);
  assert.equal(await value(closing), 1363);
  await track.evaluate(element => element.scrollIntoView({ block: 'center' }));
  const originalThumb = await opening.boundingBox();
  await page.mouse.click(originalThumb.x + originalThumb.width / 2 + 8, originalThumb.y + originalThumb.height / 2);
  assert.equal(await openInput.inputValue(), '08:17', 'Clicking a thumb off-centre without dragging rounded its exact minute value');
  const original = (await saveSchedule(page)).find(day => day.dayOfWeek === 'Monday').intervals[0];
  assert.deepEqual(original, { openTime: '05:17:00', closeTime: '19:43:00' }, 'Initial rendering rounded incoming minute precision or changed UTC conversion');

  await closed.check();
  assert(await opening.isDisabled() && await closing.isDisabled(), 'Closed-day time handles remain active');
  assert(await openInput.isDisabled() && await closeInput.isDisabled(), 'Closed-day exact times remain editable');
  await track.evaluate(element => element.scrollIntoView({ block: 'center' }));
  const disabledTrack = await track.boundingBox();
  await page.mouse.click(disabledTrack.x + disabledTrack.width / 2, disabledTrack.y + disabledTrack.height / 2);
  assert.equal(await openInput.inputValue(), '08:17');
  await closed.uncheck();
  assert.equal(await openInput.inputValue(), '08:17', 'Reopening a day lost its previous hours');
  assert.equal(await closeInput.inputValue(), '22:43');

  async function drag(slider, minute, offset = 0) {
    await track.evaluate(element => element.scrollIntoView({ block: 'center' }));
    const bar = await track.boundingBox();
    const thumb = await slider.boundingBox();
    await page.mouse.move(thumb.x + thumb.width / 2 + offset, thumb.y + thumb.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width * minute / 1440 + offset, thumb.y + thumb.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    assert.equal(await value(slider), minute, 'Dragging the time handle selected the wrong minute');
  }
  await drag(opening, 540, 8);
  await drag(closing, 1080, -7);
  assert.equal(await openInput.inputValue(), '09:00');
  assert.equal(await closeInput.inputValue(), '18:00');
  const bar = await track.boundingBox();
  await page.mouse.click(bar.x + bar.width * 720 / 1440, bar.y + bar.height / 2);
  assert.equal(await value(opening), 720, 'Track click did not move the nearest opening handle');
  await page.mouse.click(bar.x + bar.width * 1260 / 1440, bar.y + bar.height / 2);
  assert.equal(await value(closing), 1260, 'Track click did not move the nearest closing handle');
  await openInput.fill('10:00');
  await closeInput.fill('19:00');

  await opening.focus();
  await opening.press('ArrowRight');
  assert.equal(await value(opening), 615);
  await opening.press('Shift+ArrowRight');
  assert.equal(await value(opening), 616);
  await opening.press('Shift+ArrowLeft');
  assert.equal(await value(opening), 615);
  await opening.press('PageUp');
  assert.equal(await value(opening), 675);
  await opening.press('PageDown');
  assert.equal(await value(opening), 615);
  await opening.press('ArrowLeft');
  assert.equal(await value(opening), 600);
  await opening.press('Home');
  assert.equal(await value(opening), 0);
  await opening.press('End');
  assert.equal(await value(opening), 1439);
  await openInput.fill('08:00');

  await closing.focus();
  await closing.press('ArrowLeft');
  assert.equal(await value(closing), 1125);
  await closing.press('Shift+ArrowRight');
  assert.equal(await value(closing), 1126);
  await closing.press('PageDown');
  assert.equal(await value(closing), 1066);
  await closing.press('PageUp');
  assert.equal(await value(closing), 1126);
  await closing.press('Home');
  assert.equal(await value(closing), 0);
  await closing.press('End');
  assert.equal(await value(closing), 1440);
  assert.equal(await closeInput.inputValue(), '00:00', '24:00 timeline endpoint must retain a valid local wall-clock value');
  const midnightMinsk = (await saveSchedule(page)).find(day => day.dayOfWeek === 'Monday').intervals[0];
  assert.equal(midnightMinsk.closeTime, '21:00:00', 'Local midnight must still use the existing Minsk-to-UTC adapter');
  assert(!JSON.stringify(midnightMinsk).includes('24:00'), '24:00 leaked into the API payload');

  await openInput.fill('22:15');
  await closeInput.fill('02:45');
  assert.equal(await value(opening), 1335);
  assert.equal(await value(closing), 165);
  await page.getByText('Закрытие на следующий день', { exact: true }).first().waitFor();
  await selectTab(page, 'Фото');
  await selectTab(page, 'Карточка');
  assert.equal(await openInput.inputValue(), '22:15');
  assert.equal(await closeInput.inputValue(), '02:45');
  const overnight = (await saveSchedule(page)).find(day => day.dayOfWeek === 'Monday').intervals[0];
  assert.deepEqual(overnight, { openTime: '19:15:00', closeTime: '23:45:00' }, 'Overnight schedule changed the existing UTC conversion');
  await track.evaluate(element => element.scrollIntoView({ block: 'center' }));
  await assertToolbarAligned(page, 'time-slider-after-focus-and-save');
  await screenshot(page, 'schedule-range-overnight-dark-1440');
  await context.close();

  const utc = await setup('light', 390, { preciseSchedule: '1' }, 'UTC');
  const utcClosing = utc.page.getByRole('slider', { name: 'Время закрытия, Понедельник', exact: true });
  await utcClosing.focus();
  await utcClosing.press('End');
  assert.equal(await value(utcClosing), 1440);
  const midnightUtc = (await saveSchedule(utc.page)).find(day => day.dayOfWeek === 'Monday').intervals[0];
  assert.equal(midnightUtc.closeTime, '00:00:00', '24:00 endpoint should serialize as 00:00 in a UTC browser');
  await utc.context.close();

  const touch = await setup('dark', 390, { preciseSchedule: '1' });
  const touchTrack = touch.page.locator('[data-time-range-track]').first();
  const session = await touch.context.newCDPSession(touch.page);
  async function touchDrag(name, minute) {
    const handle = touch.page.getByRole('slider', { name, exact: true });
    await touchTrack.evaluate(element => element.scrollIntoView({ block: 'center' }));
    const bar = await touchTrack.boundingBox();
    const thumb = await handle.boundingBox();
    const startX = thumb.x + thumb.width / 2;
    const y = thumb.y + thumb.height / 2;
    const targetX = bar.x + bar.width * minute / 1440;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] });
    for (let step = 1; step <= 8; step++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + (targetX - startX) * step / 8, y }] });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await value(handle), minute, 'Touch drag failed to move its time handle');
  }
  await touchDrag('Время открытия, Понедельник', 540);
  await touchDrag('Время закрытия, Понедельник', 1080);
  await assertToolbarAligned(touch.page, 'time-slider-touch-mobile');
  await screenshot(touch.page, 'schedule-range-touch-dark-390');
  const panTrack = await touchTrack.boundingBox();
  const beforePan = await touch.page.locator('main').evaluate(element => element.scrollTop);
  const panX = panTrack.x + panTrack.width / 2;
  const panY = panTrack.y + panTrack.height / 2;
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: panX, y: panY }] });
  for (let step = 1; step <= 8; step++) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: panX, y: panY + step * 12 }] });
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const afterPan = await touch.page.locator('main').evaluate(element => element.scrollTop);
  assert(Math.abs(afterPan - beforePan) > 5, 'The mobile time track prevents normal vertical page scrolling');
  assert.equal(await touch.page.getByLabel('Открытие, Понедельник', { exact: true }).inputValue(), '09:00', 'Vertical track panning changed opening hours');
  assert.equal(await touch.page.getByLabel('Закрытие, Понедельник', { exact: true }).inputValue(), '18:00', 'Vertical track panning changed closing hours');
  await assertToolbarAligned(touch.page, 'time-slider-after-vertical-touch-pan');
  await touch.context.close();
}

try {
  await timeRangeFlow();
  const editing = await setup('dark', 1440);
  await editFlow(editing.page);
  await editing.context.close();
  await menuErrors();
  for (const theme of ['dark', 'light']) {
    for (const width of [320, 390, 768, 1440]) {
      const { context, page } = await setup(theme, width);
      await initialView(page, theme, width);
      await context.close();
    }
  }
  const { context, page } = await setup('dark', 390, { noSchedule: '1' });
  await page.getByRole('button', { name: 'Сохранить карточку', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Кофейня обновлена' }).waitFor();
  const noScheduleWrite = await lastWrite(page, base);
  assert(!('schedules' in noScheduleWrite.body), 'Untouched template schedule was published');
  await context.close();
  assert.deepEqual(errors, [], 'Browser runtime errors');
  await writeFile(path.join(output, 'report.json'), JSON.stringify({ screenshots, measurements, toolbarMeasurements, errors }, null, 2));
  console.log(`Shop editor: passed light/dark320/390/768/1440; ${screenshots} screenshots; flush opaque toolbar, dual-handle pointer/keyboard time ranges, midnight/overnight UTC mapping, minute precision, every card field visible, draft preservation, independent saves, paste guards, errors/retry, Management source loading and untouched schedules.`);
  console.log(`Screenshots: ${output}`);
} finally {
  await browser.close();
}
