// Real editor interactions with local, synthetic data; never writes to the CoffeePeek API.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.COFFEE_ADMIN_ORIGIN || 'http://127.0.0.1:5174';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const bundled = chromium.executablePath();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(bundled) ? bundled : '/opt/google/chrome/chrome'), headless: true });
const output = path.resolve('test-results/coffee-wave');
await mkdir(output, { recursive: true });
const errors = [];
try {
  for (const kind of ['published', 'moderation']) for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    try {
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${origin}/tests/browser/shop-editor.html?theme=light${kind === 'moderation' ? '&moderation' : ''}`);
      const wave = page.locator('select[name="coffeeWave"]');
      await wave.waitFor();
      await page.waitForFunction(() => document.querySelector('select[name="coffeeWave"]')?.value === '3');
      const save = page.getByRole('button', { name: kind === 'published' ? 'Сохранить карточку' : 'Сохранить изменения', exact: true });
      const writePath = kind === 'published' ? '/api/admin/shops/00000000-0000-4000-8000-000000000100' : '/api/moderationshops';
      const writes = () => page.evaluate(writePath => window.__shopEditorFixture.requests.filter(request => request.method === 'PUT' && request.path === writePath), writePath);
      const persist = async expected => {
        const before = (await writes()).length;
        await save.click();
        await page.waitForFunction(({ writePath, before }) => window.__shopEditorFixture.requests.filter(request => request.method === 'PUT' && request.path === writePath).length > before, { writePath, before });
        assert.equal((await writes()).at(-1).body.coffeeWave, expected);
        await page.waitForTimeout(100);
      };
      // Editing another field must preserve the stored wave.
      await page.locator('input[name="name"]').fill('Кофейня с обновлённым названием');
      await persist(3);
      // Unrelated refetches must preserve an unsaved wave selection.
      await wave.selectOption('4');
      await page.evaluate(() => window.__shopEditorFixture.refetch());
      assert.equal(await wave.inputValue(), '4');
      await persist(4);
      // Empty is null, with no synthetic zero or default first wave.
      await wave.selectOption('');
      await persist(null);
      assert.equal(await wave.inputValue(), '');
      await wave.selectOption('2');
      await persist(2);
      await wave.scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${kind} ${width}: horizontal overflow`);
      await page.screenshot({ path: path.join(output, `${kind}-${width}.png`) });
    } finally { await context.close(); }
  }
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log('PASS: published and moderation wave set/clear/preserve/refetch; 1440px and 390px.');
} finally { await browser.close(); }
