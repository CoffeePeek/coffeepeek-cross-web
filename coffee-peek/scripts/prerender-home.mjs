import { readFile, writeFile } from 'node:fs/promises';
import { renderBusinessPage, renderHomePage, renderStaticSeoPage } from '../api/public-page.mjs';

const output = new URL('../dist/', import.meta.url);
const shell = await readFile(new URL('index.html', output), 'utf8');

// Vercel serves the static index before rewrites for /. Ship its SEO at build time.
// Other routes and the public-page function use the shell without home content.
await writeFile(new URL('spa-shell.html', output), shell);
await writeFile(new URL('index.html', output), renderHomePage(shell));
await writeFile(new URL('business.html', output), renderBusinessPage(shell));
await writeFile(new URL('privacy.html', output), renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Политика конфиденциальности',
  description: 'Политика конфиденциальности сервиса CoffeePeek: какие данные обрабатываются, настройки аналитики и удаление аккаунта.',
  path: '/privacy',
}));
await writeFile(new URL('terms.html', output), renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Условия использования',
  description: 'Условия использования сервиса CoffeePeek: правила платформы, пользовательский контент и контакты.',
  path: '/terms',
}));
await writeFile(new URL('download.html', output), renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Скачать приложение',
  description: 'Скачайте приложение CoffeePeek для iOS и Android.',
  path: '/download',
}));
