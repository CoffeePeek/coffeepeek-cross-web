import { readFile, rm, writeFile } from 'node:fs/promises';
import { renderBusinessPage, renderHomePage, renderStaticSeoPage } from '../api/public-page.mjs';
import { renderPage } from '../dist-ssr/prerender.js';

const output = new URL('../dist/', import.meta.url);
const shell = await readFile(new URL('index.html', output), 'utf8');
const manifest = JSON.parse(await readFile(new URL('.vite/manifest.json', output), 'utf8'));

function collect(key, files = { js: new Set(), css: new Set() }) {
  const chunk = manifest[key];
  if (!chunk) throw new Error(`${key} is missing from the Vite manifest`);
  if (files.js.has(chunk.file)) return files;
  files.js.add(chunk.file);
  chunk.imports?.forEach(item => collect(item, files));
  chunk.css?.forEach(file => files.css.add(file));
  return files;
}

/** Ship the rendered page with its CSS inline, so first paint waits for nothing but the HTML. */
async function withPage(html, path, component, heroImage) {
  const { js, css } = collect(`src/pages/${component}.tsx`, collect('index.html'));
  const styles = await Promise.all([...css].map(file => readFile(new URL(file, output), 'utf8')));
  const preloads = [...js].filter(file => !html.includes(`/${file}"`))
    .map(file => `<link rel="modulepreload" crossorigin href="/${file}">`);
  const head = `<style>${styles.join('\n')}
#root[data-prerendered] ~ #app-startup { display: none; }
.app-js[data-theme="light"] #root[data-prerendered] { display: none; }
.app-js[data-theme="light"] #root[data-prerendered] ~ #app-startup { display: flex; }
</style>
${preloads.join('\n')}
</head>`;
  const page = await renderPage(path);
  const result = html
    // Ahead of the module scripts, so they do not delay the largest paint.
    .replace('<script type="module"', () => `${heroImage ? `<link rel="preload" href="${heroImage}" as="image" fetchpriority="high">\n  ` : ''}<link rel="preload" href="/fonts/manrope-v23-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
  <script type="module"`)
    .replace(/<link rel="stylesheet"[^>]*>\s*/g, '')
    .replace('</head>', () => head)
    .replace(/<body>[\s\S]*<\/body>/, () =>
      `<body><div id="root" data-prerendered>${page}</div><div id="app-startup"><span class="wobble-ring" role="status" aria-label="Загрузка" style="width:48px;height:48px;border-width:3px;border-top-color:#EAB308;border-right-color:#EAB308"></span></div></body>`);
  if (!result.includes('<div id="root" data-prerendered>')) throw new Error(`Could not inject the prerendered ${path}`);
  return result;
}

const save = async (file, html, path, component, heroImage) =>
  writeFile(new URL(file, output), await withPage(html, path, component, heroImage));

// Vercel serves the static index before rewrites for /. Ship its SEO at build time.
// Other routes and the public-page function use the shell without home content.
// Its entry CSS is inline too: the function's HTML then paints without another round trip.
const entryStyles = await Promise.all([...collect('index.html').css].map(file => readFile(new URL(file, output), 'utf8')));
await writeFile(new URL('spa-shell.html', output), shell
  .replace(/<link rel="stylesheet"[^>]*>\s*/g, '')
  .replace('</head>', () => `<style>${entryStyles.join('\n')}</style>\n</head>`));
await save('index.html', renderHomePage(shell), '/', 'LandingPage', '/maskot-props/maskot-with-bean.webp');
await save('new.html', shell, '/new', 'CoffeeCallPage');
await save('business.html', renderBusinessPage(shell), '/business', 'BusinessPage', '/images/drinks/cappuccino.jpg');
await save('privacy.html', renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Политика конфиденциальности',
  description: 'Политика конфиденциальности сервиса CoffeePeek: какие данные обрабатываются, настройки аналитики и удаление аккаунта.',
  path: '/privacy',
}), '/privacy', 'PrivacyPolicyPage');
await save('terms.html', renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Условия использования',
  description: 'Условия использования сервиса CoffeePeek: правила платформы, пользовательский контент и контакты.',
  path: '/terms',
}), '/terms', 'TermsOfServicePage');
await save('legal.html', renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Legal',
  description: 'Документы CoffeePeek: условия использования, политика конфиденциальности и настройки cookie.',
  path: '/legal',
}), '/legal', 'LegalPage');
await save('download.html', renderStaticSeoPage(shell, {
  title: 'CoffeePeek | Скачать приложение для iOS и Android',
  description: 'Скачайте мобильное приложение CoffeePeek для iOS и Android: карта кофеен Минска и Беларуси, адреса, часы работы, отзывы и чекины.',
  path: '/download',
}), '/download', 'AppDownloadPage');
await rm(new URL('.vite', output), { recursive: true });
// App modules keep timers alive, which would otherwise hang the build.
process.exit(0);
