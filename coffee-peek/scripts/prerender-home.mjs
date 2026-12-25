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
  heading: 'Политика конфиденциальности CoffeePeek',
  intro: 'Порядок обработки и защиты персональных данных пользователей сайта coffeepeek.by и мобильных приложений CoffeePeek в соответствии с законодательством Республики Беларусь.',
  body: `<section><h2>Основные разделы</h2><ul>
    <li>Учётные данные, профиль, публичные чекины и заявки на добавление кофеен.</li>
    <li>Опциональная продуктовая аналитика PostHog EU (работает только после явного согласия).</li>
    <li><a href="/profile/newsletter" rel="nofollow" style="color:#EAB308">Настройки новостей CoffeePeek по почте</a>.</li>
    <li>Права субъекта персональных данных и порядок удаления аккаунта и аналитических данных.</li>
  </ul></section>
  <nav aria-label="Навигация"><a href="/" style="color:#EAB308">Главная</a> · <a href="/terms" style="color:#EAB308">Условия использования</a> · <a href="/support" style="color:#EAB308">Поддержка</a></nav>`,
}));
await writeFile(new URL('terms.html', output), renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Условия использования',
  description: 'Условия использования сервиса CoffeePeek: правила платформы, пользовательский контент и контакты.',
  path: '/terms',
  heading: 'Условия использования CoffeePeek',
  intro: 'Правила доступа к сервису и мобильному приложению CoffeePeek — информационному гиду по кофейням Минска и Беларуси.',
  body: `<section><h2>Ключевые положения</h2><ul>
    <li>Информационный характер карточек кофеен, расписаний, меню и оценок посетителей.</li>
    <li>Правила публикации пользовательских чекинов, фотографий и модерации заведений.</li>
    <li>Применимое законодательство Республики Беларусь и контакты для обращений.</li>
  </ul></section>
  <nav aria-label="Навигация"><a href="/" style="color:#EAB308">Главная</a> · <a href="/privacy" style="color:#EAB308">Политика конфиденциальности</a> · <a href="/support" style="color:#EAB308">Поддержка</a></nav>`,
}));
await writeFile(new URL('download.html', output), renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Скачать приложение для iOS и Android',
  description: 'Скачайте мобильное приложение CoffeePeek для iOS и Android: карта кофеен Минска и Беларуси, адреса, часы работы, отзывы и чекины.',
  path: '/download',
  heading: 'Скачать приложение CoffeePeek',
  intro: 'Карта кофеен Минска и Беларуси, адреса, фотографии, часы работы и чекины — в мобильном приложении CoffeePeek для iOS и Android.',
  body: `<section><h2>Способы установки</h2><p>Выберите удобный вариант установки CoffeePeek: Google Play, App Store или прямая загрузка APK для Android.</p></section>
  <nav aria-label="Навигация"><a href="/" style="color:#EAB308">На главную CoffeePeek</a> · <a href="/support" style="color:#EAB308">Поддержка</a></nav>`,
}));
