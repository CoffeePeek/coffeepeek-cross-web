import { buildShopMetadata, getShopTitle, renderShopOpeningHours } from '../src/seo/shopMetadata.mjs';
import business from '../src/content/business.json' with { type: 'json' };

const SITE_URL = 'https://coffeepeek.by';
const DEFAULT_API_URL = 'https://api.coffeepeek.by';
const DEFAULT_IMAGE = `${SITE_URL}/favicon/android-chrome-512x512.png`;
export const HOME_TITLE = 'CoffeePeek — кофейни Минска и Беларуси: карта, меню и отзывы';
export const HOME_DESCRIPTION = 'CoffeePeek — мобильное приложение и гид по кофейням Минска и Беларуси. Карта кофеен, адреса, меню с ценами, фотографии, часы работы и впечатления.';
const HOME_QUESTIONS = [
  { title: 'Что такое CoffeePeek?', answer: 'CoffeePeek — приложение для тех, кто любит кофе. Находи кофейни на карте, сохраняй любимые места и делись впечатлениями от каждой чашки.' },
  { title: 'Где искать кофейни и оставлять чекины?', answer: 'В приложении CoffeePeek. Установи его на телефон, чтобы открыть карту, выбрать место и сохранить свой визит.' },
  { title: 'Можно открыть ссылку без приложения?', answer: 'Да. Ссылки на кофейни, чекины и публичные профили открываются в браузере. Можно посмотреть, чем с тобой поделились, и отправить ссылку друзьям.' },
  { title: 'Нужна ли регистрация?', answer: 'Открытые страницы по ссылке можно смотреть без аккаунта. Чтобы сохранять любимые места и делиться своими впечатлениями, войди в аккаунт в приложении.' },
];
const CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self' 'sha256-aCPMnHqPvxli7o1ymHckA/zT+Xkj7CV9/NivCyL1tF8=' 'sha256-INoOWN76dn3+MsI+OLg6LbqsFUeKjsAhmcnQwHg9+OQ=' https://accounts.google.com https://eu.i.posthog.com https://eu-assets.i.posthog.com https://va.vercel-scripts.com https://vitals.vercel-insights.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' https: data: blob:; connect-src 'self' https://api.coffeepeek.by wss://api.coffeepeek.by https://accounts.google.com https://eu.i.posthog.com https://eu-assets.i.posthog.com https://va.vercel-scripts.com https://vitals.vercel-insights.com; frame-src 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'self'; object-src 'none'";
const initialFetch = globalThis.fetch;
const shellCache = new Map();

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const stripTrailingSlash = (value) => value.replace(/\/$/, '');

function apiUrl(path) {
  const candidate = [process.env.PUBLIC_API_URL, process.env.VITE_API_URL]
    .find(value => typeof value === 'string' && /^https?:\/\//i.test(value.trim()));
  const configured = candidate ? candidate.trim() : DEFAULT_API_URL;
  return `${stripTrailingSlash(configured)}${path}`;
}

export async function fetchJson(path, { direct = false, body, signal = AbortSignal.timeout(8000) } = {}) {
  try {
    const response = await fetch(apiUrl(path), {
      method: body ? 'POST' : 'GET',
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, cache: 'no-store',
      signal,
    });
    if (!response.ok) return { ok: false, status: response.status, body: null, retryAfter: response.headers.get('Retry-After') };
    const envelope = await response.json();
    return { ok: direct || envelope?.isSuccess === true, status: response.status, body: envelope };
  } catch {
    return { ok: false, status: 503, body: null };
  }
}

function entityPath(item, section) {
  const path = item?.address?.canonicalPath;
  const prefix = `/${section}/`;
  if (typeof path !== 'string' || !path.startsWith(prefix) || !/^[^/?#\\\s]+$/.test(path.slice(prefix.length))) return undefined;
  return new URL(path, SITE_URL).pathname.startsWith(prefix) ? path : undefined;
}

function isTrustedShellOrigin(origin) {
  try {
    const url = new URL(origin);
    return url.hostname === 'coffeepeek.by' ||
      url.hostname.endsWith('.coffeepeek.by') ||
      url.hostname.endsWith('.vercel.app') ||
      url.hostname === 'localhost' ||
      url.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

async function loadSpaShell(request) {
  const requestUrl = new URL(request.url);
  const origin = isTrustedShellOrigin(requestUrl.origin) ? requestUrl.origin : SITE_URL;
  const useCache = globalThis.fetch === initialFetch;
  if (useCache && shellCache.has(origin)) return shellCache.get(origin);
  const shellUrl = new URL('/spa-shell.html', origin);
  const response = await fetch(shellUrl, {
    headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`SPA shell returned ${response.status}`);
  const html = await response.text();
  if (useCache) shellCache.set(origin, html);
  return html;
}

function serializeJsonScript(value) {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function jsonLd(value) {
  const items = Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
  return items.map(entry => `<script type="application/ld+json">${serializeJsonScript(entry)}</script>`).join('\n    ');
}

function faqSchema(questions) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map(({ title, answer }) => ({
      '@type': 'Question',
      name: title,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}

const UNSAFE_SCHEME = /^\s*(?:javascript|data|vbscript):/i;

function sanitizeSsrValue(value) {
  if (typeof value === 'string') return UNSAFE_SCHEME.test(value) ? null : value;
  if (Array.isArray(value)) return value.map(sanitizeSsrValue);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeSsrValue(item)]));
}

function injectSsrPayload(html, payload) {
  const tag = `<script id="coffeepeek-ssr-data" type="application/json">${serializeJsonScript(sanitizeSsrValue(payload))}</script>`;
  return html
    .replace(/<script\b[^>]*id=["']coffeepeek-ssr-data["'][^>]*>[\s\S]*?<\/script>\s*/gi, '')
    .replace('</head>', () => `    ${tag}\n</head>`);
}

function replaceMeta(html, { title, description, canonical, type = 'website', image = DEFAULT_IMAGE, imageWidth, imageHeight, structuredData, noindex = false }) {
  const tags = [
    `<meta name="robots" content="${noindex ? 'noindex' : 'index'}, follow">`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="CoffeePeek">`,
    '<meta property="og:locale" content="ru_BY">',
    `<meta property="og:image" content="${escapeHtml(image)}">`,
    `<meta property="og:image:alt" content="${escapeHtml(title)}">`,
    ...(image === DEFAULT_IMAGE ? [
      '<meta property="og:image:type" content="image/png">',
      '<meta property="og:image:width" content="512">',
      '<meta property="og:image:height" content="512">',
    ] : imageWidth && imageHeight ? [
      `<meta property="og:image:width" content="${escapeHtml(imageWidth)}">`,
      `<meta property="og:image:height" content="${escapeHtml(imageHeight)}">`,
    ] : []),
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(image)}">`,
    `<meta name="twitter:image:alt" content="${escapeHtml(title)}">`,
    structuredData ? jsonLd(structuredData) : '',
  ].filter(Boolean).join('\n    ');

  return html
    .replace(/<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'][^>]*>\s*/gi, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', () => `    ${tags}\n</head>`);
}

function serverContent(content, showHeader) {
  return `<div id="server-rendered-content" style="min-height:100vh;background:#1A1412;color:#fff;font-family:'Manrope',sans-serif">
    ${showHeader ? '<header style="border-bottom:1px solid #3D2F28;padding:16px clamp(20px,5vw,64px)"><a href="/" style="color:#fff;text-decoration:none;font-size:20px;font-weight:700">Coffee<span style="color:#EAB308">Peek</span></a></header>' : ''}
    ${content}
  </div><div id="app-startup"><span class="wobble-ring" role="status" aria-label="Загрузка" style="width:48px;height:48px;border-width:3px;border-top-color:#EAB308;border-right-color:#EAB308"></span></div>`;
}

function injectContent(html, content, { showHeader = true } = {}) {
  // Функции-замены: `$&` / `$'` / "$`" в названиях кофеен иначе раскрываются в куски шаблона.
  // The shell shows a loader until React replaces these children; without JavaScript the content stays readable.
  return html.replace('<div id="root"></div>', () => `<div id="root">${serverContent(content, showHeader)}</div>`);
}

function pageLayout(title, intro, body) {
  return `<main style="max-width:1120px;margin:0 auto;padding:48px 20px 72px">
    <h1 style="font-family:'Manrope',sans-serif;font-size:clamp(32px,5vw,52px);margin:0 0 12px">${escapeHtml(title)}</h1>
    ${intro ? `<p style="color:#A39E93;font-size:18px;line-height:1.6;margin:0 0 32px">${escapeHtml(intro)}</p>` : ''}
    ${body}
  </main>`;
}

function renderGonePage() {
  const body = pageLayout(
    'Раздел переехал в приложение CoffeePeek',
    'Каталог кофеен, карта, обжарщики и подборки теперь доступны в мобильном приложении CoffeePeek.',
    `<p style="display:flex;flex-wrap:wrap;gap:16px;margin:24px 0 0">
      <a href="/download" style="background:#EAB308;color:#1A1412;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:700">Скачать приложение</a>
      <a href="/" style="color:#EAB308;padding:12px 6px;text-decoration:underline;font-weight:600">На главную</a>
    </p>`,
  );
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, follow">
  <title>Раздел в приложении — CoffeePeek</title>
</head>
<body style="margin:0;min-height:100vh;background:#1A1412;color:#fff;font-family:'Manrope',system-ui,sans-serif">
  <header style="border-bottom:1px solid #3D2F28;padding:16px clamp(20px,5vw,64px)"><a href="/" style="color:#fff;text-decoration:none;font-size:20px;font-weight:700">Coffee<span style="color:#EAB308">Peek</span></a></header>
  ${body}
</body>
</html>`;
}

function renderHome() {
  const faq = HOME_QUESTIONS.map(question =>
    `<details><summary>${escapeHtml(question.title)}</summary><p>${escapeHtml(question.answer)}</p></details>`).join('');
  return pageLayout(
    'Хороший кофе. В твоём городе.',
    'Находите кофейни Минска и Беларуси, смотрите адреса, меню с ценами, фотографии и делитесь впечатлениями в приложении CoffeePeek.',
    `<section><h2>Кофейный город в одном приложении</h2><p>Карта кофеен, меню, фотографии, часы работы, оценки и чекины помогают выбрать место для следующей чашки.</p></section>
    <section><h2>Вопросы и ответы</h2>${faq}</section>
    <nav aria-label="Информация о CoffeePeek"><ul>
      <li><a href="/download">Скачать приложение</a></li>
      <li><a href="/business">Для бизнеса</a></li>
      <li><a href="/support">Поддержка</a></li>
      <li><a href="/privacy">Политика конфиденциальности</a></li>
      <li><a href="/terms">Условия использования</a></li>
    </ul></nav>`,
  );
}

function renderShopDetails(shop) {
  const address = shop.location?.address || 'Адрес уточняется';
  const coordinates = shop.location?.latitude != null && shop.location?.longitude != null
    ? `<a href="https://www.openstreetmap.org/?mlat=${encodeURIComponent(shop.location.latitude)}&mlon=${encodeURIComponent(shop.location.longitude)}" style="color:#EAB308">Открыть на карте</a>`
    : '';
  const menuItems = (shop.menu?.items || []).filter((item) => item.availability === 'Present').slice(0, 12);
  const menu = menuItems.length
    ? `<section><h2>Меню</h2><ul>${menuItems.map((item) => `<li>${escapeHtml(item.nameRu || item.nameEn || item.slug)}${item.price != null ? ` — ${escapeHtml(item.price)} ${escapeHtml(item.currency || shop.menu.currency || 'BYN')}` : ''}</li>`).join('')}</ul></section>`
    : '';
  const photos = (shop.photos || []).map(photo => photo.urls?.detail || photo.fullUrl).filter(Boolean).slice(0, 4);
  const features = [
    ['Особенности кофейни', shop.tags], ['Способы заваривания', shop.brewMethods], ['Оборудование', shop.equipments],
  ].map(([heading, items]) => Array.isArray(items) && items.some(item => item.name)
    ? `<section><h2>${heading}</h2><ul>${items.filter(item => item.name).map(item => `<li>${escapeHtml(item.name)}</li>`).join('')}</ul></section>` : '').join('');
  return pageLayout(
    getShopTitle(shop),
    shop.description?.trim(),
    `<article>
      <p><strong>Адрес:</strong> ${escapeHtml(address)}</p>
      ${shop.checkInCount ? `<p><strong>Рейтинг:</strong> ${escapeHtml(shop.rating)} из 5 · ${escapeHtml(shop.checkInCount)} чекинов</p>` : '<p>Пока без чекинов</p>'}
      ${coordinates ? `<p>${coordinates}</p>` : ''}
      ${renderShopOpeningHours(shop, escapeHtml)}
      ${photos.length ? `<section aria-label="Фотографии кофейни">${photos.map(photo => renderPhoto(photo, shop.name)).join('')}</section>` : ''}
      ${features}
      ${menu}
      ${renderEntityNames(shop.roasters, 'Обжарщики')}
      ${renderEntityNames(shop.beans, 'Кофе')}
      ${renderPublicCheckIns(shop.checkIns)}
    </article>`,
  );
}

function safeWebsite(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function renderPhoto(value, name) {
  const url = safeWebsite(value);
  return url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" loading="lazy" style="max-width:100%;max-height:480px;object-fit:contain">` : '';
}

function renderEntityNames(items, heading) {
  const names = (items || []).filter(item => item?.name).map(item => `<li>${escapeHtml(item.name)}</li>`);
  return names.length ? `<section><h2>${escapeHtml(heading)}</h2><ul>${names.join('')}</ul></section>` : '';
}

export function isPublicCheckIn(item) {
  return !!item && CHECK_IN_ID.test(item.id) && item.visibility === 'Public' && item.moderationState === 'Approved';
}

function sanitizePublicShopData(shop) {
  if (!shop || typeof shop !== 'object') return shop;
  const { userCheckIns: _userCheckIns, ...rest } = shop;
  return {
    ...rest,
    ...(shop.menu && typeof shop.menu === 'object' ? {
      menu: {
        ...shop.menu,
        ...(Array.isArray(shop.menu.items) ? { items: shop.menu.items.filter(item => item?.availability === 'Present') } : {}),
      },
    } : {}),
    ...(Array.isArray(shop.checkIns) ? { checkIns: shop.checkIns.filter(isPublicCheckIn) } : {}),
  };
}

function renderPublicCheckIns(items) {
  const cards = (items || []).filter(isPublicCheckIn).slice(0, 20).map(item => `<li>
    <h3><a href="/check-ins/${encodeURIComponent(item.id)}">${escapeHtml(checkInTitle(item))}</a></h3>
    ${item.text ? `<p>${escapeHtml(item.text)}</p>` : ''}
    ${entityPath({ address: item.author }, 'users') ? `<a href="${escapeHtml(item.author.canonicalPath)}">${escapeHtml(item.username || 'Автор')}</a>` : `<span>${escapeHtml(item.username || 'Автор')}</span>`}
  </li>`);
  return cards.length ? `<section><h2>Публичные чекины</h2><ul>${cards.join('')}</ul></section>` : '';
}

function renderNotFound() {
  return pageLayout('Страница не найдена', 'Возможно, страница была удалена или ссылка указана неверно.', '<p><a href="/" style="color:#EAB308">На главную</a></p>');
}

function renderCheckInNotFound() {
  return pageLayout('Публикация недоступна', 'Возможно, автор скрыл или удалил её, или она ещё на модерации.', '<p><a href="/" aria-label="На главную" style="color:#EAB308;font-size:24px">←</a></p>');
}

function renderUnavailable() {
  return pageLayout('Страница временно недоступна', 'Не удалось загрузить данные CoffeePeek. Попробуйте ещё раз позже.', '<p><a href="/" style="color:#EAB308">На главную</a></p>');
}

export function renderHomePage(shell) {
  const html = replaceMeta(shell, {
    title: HOME_TITLE, description: HOME_DESCRIPTION, canonical: `${SITE_URL}/`,
    structuredData: [
      {
        '@context': 'https://schema.org', '@type': 'WebSite', name: 'CoffeePeek',
        url: `${SITE_URL}/`, description: HOME_DESCRIPTION, inLanguage: 'ru-BY', image: DEFAULT_IMAGE,
      },
      faqSchema(HOME_QUESTIONS),
    ],
  });
  return injectContent(html, renderHome());
}

export function renderStaticSeoPage(shell, { title, description, path, heading, intro, body = '' }) {
  const html = replaceMeta(shell, {
    title,
    description,
    canonical: `${SITE_URL}${path}`,
  });
  return heading ? injectContent(html, pageLayout(heading, intro, body)) : html;
}

export function renderBusinessPage(shell) {
  const request = `mailto:${business.email}?subject=${encodeURIComponent('Доступ к бизнесу в CoffeePeek')}&body=${encodeURIComponent(business.requestBody)}`;
  const sections = [['cafes', business.cafes], ['roasters', business.roasters]].map(([id, section]) =>
    `<section id="${id}"><h2>${escapeHtml(section.title)} — ${escapeHtml(section.heading)}</h2>
      <p>${escapeHtml(section.intro)}</p><ul>${section.features.map(item =>
        `<li><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p></li>`).join('')}</ul></section>`).join('');
  const content = pageLayout(business.heading.join(' '), business.intro, `
    <p><a href="#access" style="color:#EAB308">Получить доступ</a></p>
    ${sections}
    <section id="access"><h2>Как получить доступ</h2><ol>${business.steps.map(step =>
      `<li><h3>${escapeHtml(step.title)}</h3><p>${escapeHtml(step.text)}</p></li>`).join('')}</ol>
      <p><a href="${escapeHtml(request)}" style="color:#EAB308">Написать нам: ${escapeHtml(business.email)}</a></p>
      <p>Если почта не открывается, используйте <a href="/support" style="color:#EAB308">форму поддержки</a>.</p>
    </section>
    <section><h2>Частые вопросы</h2>${business.questions.map(question =>
      `<details><summary>${escapeHtml(question.title)}</summary><p>${escapeHtml(question.answer)}</p></details>`).join('')}</section>
    <nav aria-label="Информация о CoffeePeek"><a href="/" style="color:#EAB308">Главная</a> · <a href="/support" style="color:#EAB308">Поддержка</a></nav>`);
  return injectContent(replaceMeta(shell, {
    title: `CoffeePeek | ${business.title}`,
    description: business.description,
    canonical: `${SITE_URL}/business`,
    structuredData: faqSchema(business.questions),
  }), content);
}

function pageImage(data) {
  const photos = [...(data.photos || [])].sort((a, b) =>
    Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) || (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
  for (const photo of [...photos, data.coverPhoto]) {
    const image = photo?.urls?.card || photo?.urls?.detail || photo?.fullUrl;
    if (image) return image;
  }
  return data.photoUrl || data.avatarUrl || DEFAULT_IMAGE;
}

const CHECK_IN_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function excerpt(text, limit = 200) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  return value.length > limit ? `${value.slice(0, limit - 1).trimEnd()}…` : value;
}

export function checkInTitle(checkIn) {
  const author = checkIn.username || 'Пользователь';
  return checkIn.kind === 'Home' ? `Кофе дома — ${author}` : `${author} в «${checkIn.shopName || 'кофейне'}»`;
}

export function checkInDescription(checkIn, title = checkInTitle(checkIn)) {
  const text = excerpt(checkIn.text);
  if (text) return text;
  const score = checkIn.kind === 'Home' ? checkIn.home?.tasteScore
    : checkIn.rating && (checkIn.rating.coffee + checkIn.rating.service + checkIn.rating.place) / 3;
  const drink = checkIn.drinkNameRu || checkIn.customDrinkName;
  return `${[
    title,
    checkIn.home?.beanName && `Зерно: ${checkIn.home.beanName}`,
    drink && `Напиток: ${drink}`,
    score && `Оценка: ${Number(score).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} из 5`,
  ].filter(Boolean).join('. ')}.`;
}

// Check-in photo URLs are API-relative; crawlers need them absolute. JPEG is the most widely supported preview format.
function checkInImage(checkIn) {
  const photos = [...(checkIn.photos || [])].sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
  for (const photo of [...photos, { url: checkIn.drinkPhotoUrl, variants: checkIn.drinkPhotoVariants }]) {
    const variant = photo?.variants?.find(v => v.purpose === 'detail' && v.format === 'jpeg');
    const url = variant?.url || photo?.url;
    if (url) {
      const resolved = safeWebsite(new URL(url, apiUrl('/')).href);
      if (resolved) return { image: resolved, imageWidth: variant?.width, imageHeight: variant?.height };
    }
  }
  return { image: DEFAULT_IMAGE };
}

function renderCheckIn(checkIn, title, description, image) {
  const links = [
    entityPath({ address: checkIn.shop }, 'coffee-shops') && `<a href="${escapeHtml(checkIn.shop.canonicalPath)}" style="color:#EAB308">${escapeHtml(checkIn.shopName || 'Кофейня')}</a>`,
    entityPath({ address: checkIn.author }, 'users') ? `<a href="${escapeHtml(checkIn.author.canonicalPath)}" style="color:#EAB308">${escapeHtml(checkIn.username || 'Пользователь')}</a>` : `<span>${escapeHtml(checkIn.username || 'Пользователь')}</span>`,
  ].filter(Boolean);
  return pageLayout(title, checkIn.text?.trim() || description, `<article>
      ${image !== DEFAULT_IMAGE ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" style="display:block;max-width:100%;max-height:640px;border-radius:16px;margin:0 0 24px">` : ''}
      ${links.length ? `<p>${links.join(' · ')}</p>` : ''}
      <p><a href="/" aria-label="На главную" style="color:#EAB308;font-size:24px">←</a></p>
    </article>`);
}

async function renderProfileCheckIns(slug) {
  const result = await fetchJson('/api/v1/feed?' + new URLSearchParams({ authorSlug: slug, pageSize: '20' }), { signal: AbortSignal.timeout(2500) });
  const items = result.body?.data?.items;
  return result.ok && Array.isArray(items) ? renderPublicCheckIns(items.map(item => item.checkIn)
    .filter(item => item?.author?.canonicalPath === `/users/${encodeURIComponent(slug)}`)) : '';
}

export async function renderPublicPage(request) {
  const url = new URL(request.url);
  const page = url.searchParams.get('view') || url.searchParams.get('page') || 'home';
  const kind = page === 'shop' ? 'shops' : url.searchParams.get('kind');
  const excluded = ['removed-web-page', 'coffee-catalog-redirect', 'catalog', 'shops', 'minsk', 'minsk-topic', 'city-redirect', 'collection'];
  if (excluded.includes(page) || (page === 'address' && !['shops', 'users'].includes(kind))) {
    return { html: renderGonePage(), status: 410, noindex: true };
  }
  const shell = await loadSpaShell(request);
  if (page === 'home') return { html: renderHomePage(shell), status: 200 };
  if (page === 'business') return { html: renderBusinessPage(shell), status: 200 };
  if (page === 'not-found') {
    const html = replaceMeta(shell, { title: 'Страница не найдена — CoffeePeek', description: 'Запрашиваемая страница не существует.', canonical: `${SITE_URL}${url.searchParams.get('path') || '/'}`, noindex: true });
    return { html: injectContent(html, renderNotFound()), status: 404, noindex: true };
  }
  if (page === 'check-in') {
    const id = url.searchParams.get('id') || '';
    const canonical = `${SITE_URL}/check-ins/${encodeURIComponent(id)}`;
    const result = CHECK_IN_ID.test(id) ? await fetchJson(`/api/v1/check-ins/${id}`) : { ok: false, status: 404 };
    const checkIn = result.body?.data;
    if (!result.ok || !checkIn || !isPublicCheckIn(checkIn)) {
      const status = result.ok ? checkIn ? 404 : 503 : result.status;
      const content = status === 404 ? renderCheckInNotFound() : renderUnavailable();
      return { html: injectContent(replaceMeta(shell, { title: 'Публикация недоступна — CoffeePeek', description: 'Публикация CoffeePeek недоступна.', canonical, noindex: true }), content), status, retryAfter: result.retryAfter, noindex: status === 404 };
    }
    const title = checkInTitle(checkIn);
    const description = checkInDescription(checkIn, title);
    const image = checkInImage(checkIn);
    const html = injectSsrPayload(
      replaceMeta(shell, { title: `${title} — CoffeePeek`, description, canonical, type: 'article', noindex: true, ...image }),
      { kind: 'check-in', id, data: checkIn },
    );
    return { html: injectContent(html, renderCheckIn(checkIn, title, description, image.image)), status: 200, noindex: true };
  }
  if (!['shop', 'address'].includes(page) || !['shops', 'users'].includes(kind)) return { html: '', status: 400 };
  const segment = page === 'shop' ? url.searchParams.get('shopId') || '' : url.searchParams.get('segment') || '';
  const prefix = kind === 'users' ? 'users' : 'coffee-shops';
  const path = url.searchParams.get('path') || `/${prefix}/${encodeURIComponent(segment)}`;
  const result = await fetchJson(`/api/${kind === 'users' ? 'Users' : 'CoffeeShops'}/by-slug/${encodeURIComponent(segment)}`, { direct: kind === 'users' });
  const data = result.body?.data;
  const address = kind === 'users' ? result.body?.address : data?.address;
  if (!result.ok || !data || !address || !entityPath({ address }, prefix)) {
    const status = result.ok ? 503 : result.status;
    const content = status === 404 ? renderNotFound() : renderUnavailable();
    return { html: injectContent(replaceMeta(shell, { title: 'CoffeePeek', description: 'Публичная страница CoffeePeek', canonical: `${SITE_URL}${path}`, noindex: true }), content), status, retryAfter: result.retryAfter, noindex: status === 404 };
  }
  if (path !== address.canonicalPath) return { html: '', status: 301, location: address.canonicalPath };
  const canonical = SITE_URL + address.canonicalPath;
  const image = pageImage(data);
  if (kind === 'shops') {
    const { title, description, structuredData, breadcrumbData } = buildShopMetadata(data, canonical);
    const publicShop = sanitizePublicShopData(data);
    const html = injectSsrPayload(
      replaceMeta(shell, {
        title,
        description,
        canonical,
        type: 'business.business',
        image,
        structuredData: [{ ...structuredData, image }, breadcrumbData],
      }),
      { kind: 'shops', segment: address.slug, address, data: publicShop },
    );
    return { html: injectContent(html, renderShopDetails(data)), status: 200 };
  }
  const title = data.userName || 'CoffeePeek';
  const about = typeof data.about === 'string' ? data.about.trim() : '';
  const description = about || `Публичный профиль ${title} в CoffeePeek${data.checkInCount > 0 ? `: чекинов — ${data.checkInCount}` : ''}.`;
  const thinProfile = Boolean(data.isBlockedByViewer) || (!about && !(data.checkInCount > 0));
  const checkIns = data.isBlockedByViewer ? '' : await renderProfileCheckIns(address.slug);
  const html = injectSsrPayload(
    replaceMeta(shell, { title: `${title} — CoffeePeek`, description, canonical, image, noindex: thinProfile }),
    { kind: 'users', segment: address.slug, address, data },
  );
  return {
    html: injectContent(html, pageLayout(title, about || description, `${image !== DEFAULT_IMAGE ? renderPhoto(image, title) : ''}<p>Чекинов: ${escapeHtml(data.checkInCount)}</p>${checkIns}`)),
    status: 200,
    noindex: thinProfile,
  };
}

export default {
  async fetch(request) {
    try {
      const { html, status, location, retryAfter, noindex } = await renderPublicPage(request);
      const robotsHeader = status === 404 || status === 410 ? 'noindex' : noindex ? 'noindex, follow' : undefined;
      return new Response(html, {
        status,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': status === 200 ? 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' : 'no-store',
          ...(location ? { Location: location } : {}),
          ...(retryAfter || status >= 500 ? { 'Retry-After': retryAfter || '60' } : {}),
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Content-Security-Policy': CONTENT_SECURITY_POLICY,
          ...(robotsHeader ? { 'X-Robots-Tag': robotsHeader } : {}),
        },
      });
    } catch {
      return new Response('Public page is temporarily unavailable', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60' },
      });
    }
  },
};
