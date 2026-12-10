// Exercise the real editor with synthetic API data; never writes to production.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/tests/browser/shop-editor.html?inactiveTags=1`);
    const retired = page.getByRole('group', { name: 'Недоступные назначенные теги' });
    await retired.waitFor();
    assert.match(await retired.innerText(), /Альтернативное заваривание.*Отключён/s);
    await page.getByRole('button', { name: 'Сохранить теги', exact: true }).click();
    await page.getByText('Снимите недоступные теги перед сохранением: Альтернативное заваривание', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.__shopEditorFixture.requests.filter(r => r.method === 'PUT' && r.path.endsWith('/tags')).length), 0);
    // Refetching shop data must not discard the current unsaved selections.
    await page.getByRole('button', { name: 'С собой', exact: true }).click();
    await page.evaluate(() => window.__shopEditorFixture.refetch());
    await page.getByRole('button', { name: 'Снять тег «Альтернативное заваривание»', exact: true }).click();
    assert.equal(await retired.count(), 0);
    await page.getByRole('button', { name: 'Сохранить теги', exact: true }).click();
    await page.getByText('Теги сохранены', { exact: true }).waitFor();
    const writes = await page.evaluate(() => window.__shopEditorFixture.requests.filter(r => r.method === 'PUT' && r.path.endsWith('/tags')));
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].body.tagIds, [51, 52, 53].map(n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`));
    await page.reload();
    await page.getByRole('group', { name: 'Недоступные назначенные теги' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Альтернативное заваривание', exact: true }).count(), 0, 'Retired tags cannot be selected again');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Shop tags acceptance passed at ${width}px`);
  }
} finally { await browser.close(); }
