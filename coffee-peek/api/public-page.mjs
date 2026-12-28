import { buildShopMetadata, getShopTitle, renderShopOpeningHours } from '../src/seo/shopMetadata.mjs';
import cityCatalog from '../src/seo/cityCatalog.json' with { type: 'json' };
import shopCatalog from '../src/seo/shopCatalog.json' with { type: 'json' };
import minsk from '../src/constants/minskCatalog.json' with { type: 'json' };
import extraTopics from '../src/seo/cityTopics.json' with { type: 'json' };
import business from '../src/content/business.json' with { type: 'json' };
import tokens from '../src/design-system/tokens.json' with { type: 'json' };
import canonicalAliases from '../src/seo/canonicalAliases.json' with { type: 'json' };

const color = tokens.themes.dark;
const SITE_URL = 'https://coffeepeek.by';
const DEFAULT_API_URL = 'https://api.coffeepeek.by';
// The Shops service caps editorial collections and the detail page size at 50.
const EDITORIAL_COLLECTION_ITEM_LIMIT = 50;
const DEFAULT_IMAGE = `${SITE_URL}/favicon/android-chrome-512x512.png`;
const SOCIAL_COVER = `${SITE_URL}/images/social/coffeepeek-share-v1.jpg`;
const SOCIAL_COVER_ALT = 'coffeepeek. Карта кофеен Беларуси и экран приложения с картой.';
export const HOME_TITLE = 'coffeepeek. — кофейни Минска и Беларуси: карта, меню и отзывы';
export const HOME_DESCRIPTION = 'coffeepeek — мобильное приложение и гид по кофейням Минска и Беларуси. Карта кофеен, адреса, фотографии, часы работы, впечатления и меню, где оно указано.';
const HOME_QUESTIONS = [
  { title: 'Что такое coffeepeek?', answer: 'coffeepeek — приложение для тех, кто любит кофе. Находи кофейни на карте, сохраняй любимые места и делись впечатлениями от каждой чашки.' },
  { title: 'Где искать кофейни и оставлять чекины?', answer: 'В приложении coffeepeek. Установи его на телефон, чтобы открыть карту, выбрать место и сохранить свой визит.' },
  { title: 'Можно открыть ссылку без приложения?', answer: 'Да. Ссылки на кофейни, чекины и публичные профили открываются в браузере. Можно посмотреть, чем с тобой поделились, и отправить ссылку друзьям.' },
  { title: 'Нужна ли регистрация?', answer: 'Открытые страницы по ссылке можно смотреть без аккаунта. Чтобы сохранять любимые места и делиться своими впечатлениями, войди в аккаунт в приложении.' },
];
const CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self' 'sha256-gHKDnPFcVjfnn2e2UEtl6wbHhgwB4+ai96lPGUhhYd4=' 'sha256-HGW1vJb4nTcn3HmLSjjR3gb9Uahp7lTpkUY4aeAyvCk=' https://accounts.google.com https://eu.i.posthog.com https://eu-assets.i.posthog.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://mc.yandex.ru https://mc.yandex.by https://mc.yandex.com https://yastatic.net; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' https: data: blob:; connect-src 'self' https://api.coffeepeek.by wss://api.coffeepeek.by https://tiles.openfreemap.org https://accounts.google.com https://eu.i.posthog.com https://eu-assets.i.posthog.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://mc.yandex.ru https://mc.yandex.by https://mc.yandex.com https://mc.webvisor.com https://mc.webvisor.org wss://mc.yandex.ru wss://mc.yandex.by wss://mc.yandex.com wss://mc.webvisor.com wss://mc.webvisor.org; worker-src 'self' blob:; child-src 'self' blob: https://mc.yandex.ru https://mc.yandex.by https://mc.yandex.com https://mc.webvisor.com https://mc.webvisor.org; frame-src 'self' https://accounts.google.com blob: https://mc.yandex.ru https://mc.yandex.by https://mc.yandex.com https://mc.webvisor.com https://mc.webvisor.org; frame-ancestors 'none'; base-uri 'self'; object-src 'none'";
const initialFetch = globalThis.fetch;
const shellCache = new Map();

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const stripTrailingSlash = (value) => value.replace(/\/$/, '');

export function apiUrl(path) {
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

export function entityPath(item, section) {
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

function breadcrumbSchema(crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(({ name, item }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item,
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
  const useSocialCover = image === DEFAULT_IMAGE;
  const socialImage = useSocialCover ? SOCIAL_COVER : image;
  const imageAlt = useSocialCover ? SOCIAL_COVER_ALT : title;
  const tags = [
    `<meta name="robots" content="${noindex ? 'noindex' : 'index'}, follow">`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${tokens.name}">`,
    '<meta property="og:locale" content="ru_BY">',
    `<meta property="og:image" content="${escapeHtml(socialImage)}">`,
    `<meta property="og:image:alt" content="${escapeHtml(imageAlt)}">`,
    ...(useSocialCover ? [
      '<meta property="og:image:type" content="image/jpeg">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
    ] : imageWidth && imageHeight ? [
      `<meta property="og:image:width" content="${escapeHtml(imageWidth)}">`,
      `<meta property="og:image:height" content="${escapeHtml(imageHeight)}">`,
    ] : []),
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(socialImage)}">`,
    `<meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}">`,
    structuredData ? jsonLd(structuredData) : '',
  ].filter(Boolean).join('\n    ');

  return html
    .replace(/<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'][^>]*>\s*/gi, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', () => `    ${tags}\n</head>`);
}

// Mirrors the React pages' first screen (same tokens and sizes), because visitors see it until React takes over.
const SERVER_STYLES = `<style>
#server-rendered-content{--bg:${color.background};--text:${color.text};--muted:${color.textSecondary};min-height:100vh;background:var(--bg);color:var(--text);font-family:'Manrope',sans-serif;overflow-wrap:anywhere}
.sr-main{max-width:1120px;margin:0 auto;padding:32px 16px 72px;line-height:1.55}
.sr-main h1{margin:0 0 12px;font-size:clamp(34px,5.4vw,68px);line-height:1.04;letter-spacing:-.045em;font-weight:800}
.sr-main h2{margin:28px 0 12px;font-size:22px;line-height:28px;letter-spacing:-.02em;font-weight:700}
.sr-main ul{margin:0;padding:0;list-style:none}
.sr-main li{padding:4px 0}
.sr-main a:not(.sr-address){color:${color.accent}}
.sr-intro{margin:0 0 24px;color:var(--muted);font-size:17px;white-space:pre-line}
.sr-shop{padding-top:0}
.sr-hero{position:relative;height:340px;margin:0 -16px 20px;overflow:hidden;border-radius:0 0 ${tokens.radius.card}px ${tokens.radius.card}px;background:${color.surface};color:#fff}
.sr-hero img{width:100%;height:100%;object-fit:cover}
.sr-hero:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.2),transparent 30%,rgba(0,0,0,.12) 48%,rgba(0,0,0,.8))}
.sr-hero>div{position:absolute;z-index:1;left:20px;right:20px;bottom:20px}
.sr-hero h1{margin:0;font-size:34px;line-height:1.1;letter-spacing:-.03em;font-weight:700;text-transform:none}
.sr-address{display:flex;align-items:center;min-height:44px;font-size:15px;color:#fff;text-decoration:none}
.sr-photo{display:block;max-width:100%;max-height:640px;border-radius:16px;margin:0 0 24px}
.sr-avatar{width:88px;height:88px;border-radius:50%;object-fit:cover}
@media(min-width:768px){.sr-hero{height:420px;margin:0 0 24px;border-radius:${tokens.radius.card}px}}
</style>`;

// Same markup and classes as src/components/Header.tsx; the styles come with the page's own stylesheet (src/site.css).
const SERVER_WORDMARK = `<span>coffee<span style="color:${color.accent}">peek.</span></span>`;
const SERVER_HEADER = `<header class="site-header"><div><a href="/" class="site-header-logo" aria-label="coffeepeek.">${SERVER_WORDMARK}</a><nav aria-label="Разделы сайта"><a href="/search">поиск</a><a href="/map">карта</a><a href="/picks">подборки</a><a href="/roasters">обжарщики</a><a href="/business">для бизнеса</a></nav><a href="/download" class="site-header-download">скачать</a></div></header>`;

function serverContent(content, showHeader) {
  return `<div id="server-rendered-content">${SERVER_STYLES}
    ${showHeader ? SERVER_HEADER : ''}
    ${content}
  </div>`;
}

function injectContent(html, content, { showHeader = true } = {}) {
  // Функции-замены: `$&` / `$'` / "$`" в названиях кофеен иначе раскрываются в куски шаблона.
  // CSS shows this content instead of #root until React commits the page (ServerContentSwap).
  return html.replace('<div id="root"></div>', () => `${serverContent(content, showHeader)}<div id="root"></div>`);
}

function pageLayout(title, intro, body, { hero } = {}) {
  return `<main class="sr-main${hero ? ' sr-shop' : ''}">
    ${hero || `<h1>${escapeHtml(title)}</h1>`}
    ${intro ? `<p class="sr-intro">${escapeHtml(intro)}</p>` : ''}
    ${body}
  </main>`;
}

function renderGonePage() {
  const body = pageLayout(
    'Раздел переехал в приложение coffeepeek',
    'Личные разделы и каталог зерна доступны в мобильном приложении coffeepeek. Кофейни, подборки, обжарщики и карта открыты прямо на сайте.',
    `<p style="display:flex;flex-wrap:wrap;gap:16px;margin:24px 0 0">
      <a href="/search" style="background:${color.accent};color:${color.onAccent};padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600">Поиск кофеен</a>
      <a href="/picks" style="padding:12px 6px;text-decoration:underline;font-weight:600">Подборки</a>
      <a href="/download" style="padding:12px 6px;text-decoration:underline;font-weight:600">Скачать приложение</a>
      <a href="/" style="padding:12px 6px;text-decoration:underline;font-weight:600">На главную</a>
    </p>`,
  );
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, follow">
  <title>Раздел в приложении — coffeepeek.</title>
</head>
<body style="margin:0;min-height:100vh;background:${color.background};color:${color.text};font-family:'Manrope',system-ui,sans-serif">
  <header style="border-bottom:1px solid ${color.border};padding:16px clamp(20px,5vw,64px)"><a href="/" style="color:${color.text};text-decoration:none;font-size:22px;font-weight:800;letter-spacing:-.025em">${SERVER_WORDMARK}</a></header>
  <div id="server-rendered-content">${SERVER_STYLES}${body}</div>
</body>
</html>`;
}

const cityTopics = [...Object.values(minsk.collections), ...extraTopics.topics];

/** The Minsk collections are already part of the links on every page. */
function renderTopicLinks(city) {
  const topics = extraTopics.topics.filter(topic => topic.path.startsWith(`/cities/${city.slug}/`));
  if (!topics.length) return '';
  const heading = `Подборки кофеен ${city.genitive}`;
  return `<nav aria-label="${heading}"><h2>${heading}</h2><ul>${topics.map(topic =>
    `<li><a href="${topic.path}">${topic.heading}</a></li>`).join('')}</ul></nav>`;
}

function renderCityLinks() {
  return `<nav aria-label="Кофейни по городам"><h2>Кофейни по городам</h2><ul>${cityCatalog.map(city =>
    `<li><a href="/cities/${city.slug}">Кофейни ${city.genitive}</a></li>`).join('')}${Object.values(minsk.collections).map(topic => `<li><a href="${topic.path}">${topic.heading}</a></li>`).join('')}</ul></nav>`;
}

function renderCatalogPagination(path, current, total) {
  const href = n => n === 1 ? path : `${path}/page/${n}`;
  if (total <= 1) return '';
  return `<nav aria-label="Страницы каталога">
    ${current > 1 ? `<a href="${href(current - 1)}">Назад</a>` : ''}
    <span>Страница ${current} из ${total}</span>
    ${current < total ? `<a href="${href(current + 1)}">Далее</a>` : ''}
    ${current > 2 ? `<a href="${path}">На первую</a>` : ''}
  </nav>`;
}

function renderHome() {
  const faq = HOME_QUESTIONS.map(question =>
    `<details><summary>${escapeHtml(question.title)}</summary><p>${escapeHtml(question.answer)}</p></details>`).join('');
  return pageLayout(
    'Хороший кофе. В твоём городе.',
    'Находите кофейни Минска и Беларуси, смотрите адреса, фотографии и часы работы, делитесь впечатлениями в приложении coffeepeek.',
    `<section><h2>Кофейный город в одном приложении</h2><p>Карта кофеен, редакционные подборки, поиск кофеен и обжарщиков, меню, фотографии, часы работы, оценки и чекины помогают выбрать место для следующей чашки.</p></section>
    <nav aria-label="Разделы coffeepeek"><ul>
      <li><a href="/shops">Каталог кофеен</a></li>
      <li><a href="/search">Поиск кофеен и обжарщиков</a></li>
      <li><a href="/picks">Подборки кофеен</a></li>
      <li><a href="/map">Карта кофеен</a></li>
      <li><a href="/roasters">Обжарщики кофе</a></li>
      <li><a href="/download">Скачать приложение</a></li>
      <li><a href="/business">Для бизнеса</a></li>
      <li><a href="/support">Поддержка</a></li>
      <li><a href="/privacy">Политика конфиденциальности</a></li>
      <li><a href="/terms">Условия использования</a></li>
    </ul></nav>
    ${renderCityLinks()}
    <section><h2>Вопросы и ответы</h2>${faq}</section>`,
  );
}

function safeWebsite(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function resolveApiMediaUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('//')) return '';
  if (/^https?:\/\//i.test(trimmed)) return safeWebsite(trimmed);
  if (!trimmed.startsWith('/api/')) return '';
  return safeWebsite(new URL(trimmed, apiUrl('/')).href);
}

function renderPhoto(value, name) {
  const url = safeWebsite(value);
  return url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" loading="lazy" style="max-width:100%;max-height:480px;object-fit:contain">` : '';
}

function renderEntityNames(items, heading, section) {
  const rows = (items || []).filter(item => item?.name).map(item => {
    const link = section ? entityPath(item, section) : undefined;
    return link
      ? `<li><a href="${escapeHtml(link)}">${escapeHtml(item.name)}</a></li>`
      : `<li>${escapeHtml(item.name)}</li>`;
  });
  return rows.length ? `<section><h2>${escapeHtml(heading)}</h2><ul>${rows.join('')}</ul></section>` : '';
}

// Same markup and classes as src/components/coffeeshop/ShopCheckInQr.tsx.
function renderCheckInQr(shop, shopPath) {
  return `<main class="px-5 pb-16 pt-4 sm:pt-10"><div class="page-head">
    <div class="page-head-gear" aria-hidden="true"><img src="/images/call/3d/cappuccino.webp" alt="" width="520" height="380"><img src="/images/call/3d/portafilter.webp" alt="" width="520" height="256"></div>
    <h1 class="site-title">Отметь кофе в приложении.</h1>
    <p class="site-lead">Кофейня <strong class="normal-case text-text">${escapeHtml(shop.name)}</strong></p>
    <a href="/download/auto" class="site-button mt-2">Установить coffeepeek</a>
    <p class="site-lead">После установки отсканируй QR ещё раз: откроется чекин этой кофейни.</p>
    <a href="${escapeHtml(shopPath)}" class="site-button is-quiet">О кофейне</a>
  </div></main>`;
}

function renderShopDetails(shop) {
  const address = shop.location?.address || 'Адрес уточняется';
  const coordinates = shop.location?.latitude != null && shop.location?.longitude != null
    ? `<a href="https://www.openstreetmap.org/?mlat=${encodeURIComponent(shop.location.latitude)}&mlon=${encodeURIComponent(shop.location.longitude)}">Открыть на карте</a> · <a href="/map?lat=${encodeURIComponent(shop.location.latitude)}&lon=${encodeURIComponent(shop.location.longitude)}">Карта coffeepeek</a>`
    : '';
  const menuItems = (shop.menu?.items || []).filter((item) => item.availability === 'Present').slice(0, 12);
  const menu = menuItems.length
    ? `<section><h2>Меню</h2><ul>${menuItems.map((item) => `<li>${escapeHtml(item.nameRu || item.nameEn || item.slug)}${item.price != null ? ` — ${escapeHtml(item.price)} ${escapeHtml(item.currency || shop.menu.currency || 'BYN')}` : ''}</li>`).join('')}</ul></section>`
    : '';
  // Same order as PhotoGallery, so the hero photo does not change when React takes over.
  const photos = [...(shop.photos || [])]
    .sort((a, b) => (a.sortIndex ?? Number.MAX_SAFE_INTEGER) - (b.sortIndex ?? Number.MAX_SAFE_INTEGER))
    .map(photo => safeWebsite(photo.urls?.detail || photo.fullUrl)).filter(Boolean).slice(0, 4);
  const hero = `<section class="sr-hero">${photos.length ? `<img src="${escapeHtml(photos[0])}" alt="${escapeHtml(shop.name)}" fetchpriority="high">` : ''}
      <div><h1>${escapeHtml(shop.name)}</h1><span class="sr-address">${escapeHtml(address)}</span></div></section>`;
  const features = [
    ['Особенности кофейни', shop.tags], ['Способы заваривания', shop.brewMethods], ['Оборудование', shop.equipments],
  ].map(([heading, items]) => Array.isArray(items) && items.some(item => item.name)
    ? `<section><h2>${heading}</h2><ul>${items.filter(item => item.name).map(item => `<li>${escapeHtml(item.name)}</li>`).join('')}</ul></section>` : '').join('');
  return pageLayout(
    getShopTitle(shop),
    shop.description?.trim(),
    `<article>
      <p><strong>Адрес:</strong> ${escapeHtml(address)}</p>
      ${shop.checkInCount ? `<p><strong>Рейтинг:</strong> ${escapeHtml(shop.rating)} из 5 · ${escapeHtml(shop.checkInCount)} чекинов</p>` : '<p>Пока без чекинов. Первый можно оставить в приложении coffeepeek.</p>'}
      ${coordinates ? `<p>${coordinates}</p>` : ''}
      ${renderShopOpeningHours(shop, escapeHtml)}
      ${photos.length > 1 ? `<section aria-label="Фотографии кофейни">${photos.slice(1).map(photo => renderPhoto(photo, shop.name)).join('')}</section>` : ''}
      ${features}
      ${menu}
      ${renderEntityNames(shop.roasters, 'Обжарщики', 'roasters')}
      ${renderEntityNames(shop.beans, 'Кофе')}
      ${renderPublicCheckIns(shop.checkIns)}
      <nav aria-label="Навигация"><a href="/search">Все кофейни</a> · <a href="/picks">Подборки</a> · <a href="/map">Карта</a></nav>
    </article>`,
    { hero },
  );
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
  return pageLayout('Страница не найдена', 'Возможно, страница была удалена или ссылка указана неверно.', '<p><a href="/">На главную</a></p>');
}

function renderCheckInNotFound() {
  return pageLayout('Публикация недоступна', 'Возможно, автор скрыл или удалил её, или она ещё на модерации.', '<p><a href="/" aria-label="На главную" style="font-size:22px">←</a></p>');
}

function renderUnavailable() {
  return pageLayout('Страница временно недоступна', 'Не удалось загрузить данные coffeepeek. Попробуйте ещё раз позже.', '<p><a href="/">На главную</a></p>');
}

export function renderHomePage(shell) {
  const html = replaceMeta(shell, {
    title: HOME_TITLE, description: HOME_DESCRIPTION, canonical: `${SITE_URL}/`,
    structuredData: [
      {
        '@context': 'https://schema.org', '@type': 'WebSite', name: tokens.name, alternateName: ['coffeepeek', 'CoffeePeek', 'coffeepeek.by'],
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
  const request = `mailto:${business.email}?subject=${encodeURIComponent('Доступ к бизнесу в coffeepeek')}&body=${encodeURIComponent(business.requestBody)}`;
  const sections = [['cafes', business.cafes], ['roasters', business.roasters]].map(([id, section]) =>
    `<section id="${id}"><h2>${escapeHtml(section.title)} — ${escapeHtml(section.heading)}</h2>
      <p>${escapeHtml(section.intro)}</p><ul>${section.features.map(item =>
        `<li><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p></li>`).join('')}</ul></section>`).join('');
  const content = pageLayout(business.heading.join(' '), business.intro, `
    <p><a href="#access">Получить доступ</a></p>
    ${sections}
    <section id="access"><h2>Как получить доступ</h2><ol>${business.steps.map(step =>
      `<li><h3>${escapeHtml(step.title)}</h3><p>${escapeHtml(step.text)}</p></li>`).join('')}</ol>
      <p><a href="${escapeHtml(request)}">Написать нам: ${escapeHtml(business.email)}</a></p>
      <p>Если почта не открывается, используйте <a href="/support">форму поддержки</a>.</p>
    </section>
    <section><h2>Частые вопросы</h2>${business.questions.map(question =>
      `<details><summary>${escapeHtml(question.title)}</summary><p>${escapeHtml(question.answer)}</p></details>`).join('')}</section>
    <nav aria-label="Информация о coffeepeek"><a href="/">Главная</a> · <a href="/support">Поддержка</a></nav>`);
  return injectContent(replaceMeta(shell, {
    title: `coffeepeek. | ${business.title}`,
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
  return checkIn.kind === 'Home' ? `Кофе дома — ${author}` : `${author} — чекин в кофейне «${checkIn.shopName || 'Без названия'}»`;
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

function renderCheckInFacts(checkIn) {
  const timestamp = [checkIn.visitedAt, checkIn.createdAtUtc]
    .find(value => typeof value === 'string' && Number.isFinite(Date.parse(value)));
  const date = timestamp ? new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Minsk',
  }).format(new Date(timestamp)) : '';
  const score = value => Number.isFinite(value) && value >= 1 && value <= 5 ? `${value} из 5` : '';
  const facts = [
    ['Напиток', checkIn.drinkNameRu || checkIn.customDrinkName],
    ['Зерно', checkIn.home?.beanName],
    ['Кофе', score(checkIn.rating?.coffee)],
    ['Сервис', score(checkIn.rating?.service)],
    ['Атмосфера', score(checkIn.rating?.place)],
    ['Вкус', score(checkIn.home?.tasteScore)],
  ].filter(([, value]) => typeof value === 'string' && value.trim());
  return `<p>Публичный ${checkIn.kind === 'Home' ? 'домашний чекин' : 'чекин в кофейне'}${date
    ? ` · <time datetime="${escapeHtml(timestamp)}">${escapeHtml(date)}</time>` : ''}</p>
    ${facts.length ? `<dl>${facts.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>` : ''}`;
}

function renderCheckIn(checkIn, title, description, image) {
  const links = [
    entityPath({ address: checkIn.shop }, 'coffee-shops') && `<a href="${escapeHtml(checkIn.shop.canonicalPath)}">${escapeHtml(checkIn.shopName || 'Кофейня')}</a>`,
    entityPath({ address: checkIn.author }, 'users') ? `<a href="${escapeHtml(checkIn.author.canonicalPath)}">${escapeHtml(checkIn.username || 'Пользователь')}</a>` : `<span>${escapeHtml(checkIn.username || 'Пользователь')}</span>`,
  ].filter(Boolean);
  return pageLayout(title, checkIn.text?.trim() || description, `<article aria-label="Публичный чекин">
      ${renderCheckInFacts(checkIn)}
      ${image !== DEFAULT_IMAGE ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" class="sr-photo" fetchpriority="high">` : ''}
      ${links.length ? `<p>${links.join(' · ')}</p>` : ''}
      <p><a href="/" aria-label="На главную" style="font-size:22px">←</a></p>
    </article>`);
}

async function renderProfileCheckIns(slug) {
  const result = await fetchJson('/api/v1/feed?' + new URLSearchParams({ authorSlug: slug, pageSize: '20' }), { signal: AbortSignal.timeout(2500) });
  const items = result.body?.data?.items;
  return result.ok && Array.isArray(items) ? renderPublicCheckIns(items.map(item => item.checkIn)
    .filter(item => item?.author?.canonicalPath === `/users/${encodeURIComponent(slug)}`)) : '';
}

export async function fetchAllEditorialCollections({ strict = false } = {}) {
  const citiesResult = await fetchJson('/api/Catalogs/cities', { signal: AbortSignal.timeout(4000) });
  if (strict && !citiesResult.ok) throw new Error('Public cities catalog unavailable');
  const cities = Array.isArray(citiesResult.body?.data) ? citiesResult.body.data : [];
  const citySlugs = [...new Set(cities.map(city => {
    const raw = city?.address?.slug || (typeof city?.address?.canonicalPath === 'string' && city.address.canonicalPath.startsWith('/cities/')
      ? city.address.canonicalPath.slice('/cities/'.length)
      : '');
    return raw;
  }).filter(slug => typeof slug === 'string' && /^[^/?#\\\s]+$/.test(slug)))];
  const requests = [
    fetchJson('/api/v1/editorial-collections', { signal: AbortSignal.timeout(4000) }),
    ...citySlugs.map(citySlug => fetchJson('/api/v1/editorial-collections?' + new URLSearchParams({ citySlug }), { signal: AbortSignal.timeout(4000) })),
  ];
  const responses = await Promise.all(requests);
  if (strict && responses.some(response => !response.ok)) throw new Error('Editorial collections unavailable');
  const unique = new Map();
  for (const response of responses) {
    if (!response.ok || !Array.isArray(response.body?.data?.items)) continue;
    for (const item of response.body.data.items) {
      if (!item?.slug || typeof item.canonicalPath !== 'string' || !item.canonicalPath.startsWith('/picks/')) continue;
      if (!unique.has(item.slug)) unique.set(item.slug, item);
    }
  }
  const items = [...unique.values()].sort((left, right) =>
    (left.sortOrder ?? 0) - (right.sortOrder ?? 0) || String(left.title || '').localeCompare(String(right.title || ''), 'ru'));
  return { items, cities, ok: responses.some(response => response.ok) };
}

function renderPicksList(items) {
  const cards = items.map(item => {
    const cover = resolveApiMediaUrl(item.cover?.url);
    return `<li style="margin:0 0 24px">
      <h2><a href="${escapeHtml(item.canonicalPath)}">${escapeHtml(item.title)}</a></h2>
      <p style="color:var(--muted)">${escapeHtml(item.cityName || 'Все города')} · ${escapeHtml(item.visibleShopCount)} кофеен</p>
      ${cover ? renderPhoto(cover, item.title) : ''}
      ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
    </li>`;
  }).join('');
  return `<section>
    ${cards ? `<ul>${cards}</ul>` : '<p>Пока нет опубликованных подборок.</p>'}
    <nav aria-label="Навигация"><a href="/search">Поиск кофеен</a> · <a href="/map">Карта</a> · <a href="/roasters">Обжарщики</a></nav>
  </section>`;
}

function renderPickDetail(pick) {
  const cover = resolveApiMediaUrl(pick.cover?.url);
  const shops = (pick.items || []).map((item, index) => {
    const path = entityPath({ address: item.address }, 'coffee-shops');
    const title = item.name || 'Кофейня';
    const address = [item.cityName, item.streetAddress].filter(Boolean).join(', ');
    return `<li style="margin:0 0 20px">
      <h3>${index + 1}. ${path ? `<a href="${escapeHtml(path)}">${escapeHtml(title)}</a>` : escapeHtml(title)}</h3>
      ${address ? `<p>${escapeHtml(address)}</p>` : ''}
      ${item.checkInCount && typeof item.rating === 'number' ? `<p>Рейтинг: ${escapeHtml(item.rating)} из 5 · ${escapeHtml(item.checkInCount)} чекинов</p>` : ''}
      ${item.note ? `<blockquote>${escapeHtml(item.note)}</blockquote>` : ''}
    </li>`;
  }).join('');
  return `<article>
    <nav aria-label="Навигационная цепочка"><a href="/picks">Все подборки</a></nav>
    <p style="color:var(--muted)">${escapeHtml(pick.cityName || 'Все города')} · ${escapeHtml(pick.visibleShopCount ?? pick.items?.length ?? 0)} кофеен</p>
    ${cover ? renderPhoto(cover, pick.title) : ''}
    <section><h2>Кофейни в подборке</h2>${shops ? `<ol>${shops}</ol>` : '<p>В этой подборке пока нет кофеен.</p>'}</section>
  </article>`;
}

function renderRoasterDetails(roaster) {
  const photos = (roaster.photos || []).map(photo => photo.urls?.detail || photo.fullUrl).filter(Boolean).slice(0, 4);
  const tags = Array.isArray(roaster.tags) && roaster.tags.some(tag => tag?.name)
    ? `<section><h2>Особенности</h2><ul>${roaster.tags.filter(tag => tag?.name).map(tag => `<li>${escapeHtml(tag.name)}</li>`).join('')}</ul></section>`
    : '';
  const shops = (roaster.shops || []).flatMap(shop => {
    const path = entityPath({ address: shop.address ?? shop.publicAddress }, 'coffee-shops');
    return path ? [`<li><a href="${escapeHtml(path)}">${escapeHtml(shop.name)}</a></li>`] : [];
  });
  const bags = (roaster.coffeeShelf?.items ?? []).slice(0, 9).flatMap(bag => {
    if (typeof bag?.slug !== 'string' || !bag.slug || !bag.name) return [];
    return [`<li><a href="/coffees/${encodeURIComponent(bag.slug)}">${escapeHtml(bag.name)}</a></li>`];
  });
  return `<article>
    <nav aria-label="Навигационная цепочка"><a href="/roasters">Все обжарщики</a> · <a href="/search">Поиск кофеен</a></nav>
    ${roaster.location?.address ? `<p><strong>Адрес:</strong> ${escapeHtml(roaster.location.address)}</p>` : ''}
    ${photos.length ? `<section aria-label="Фотографии обжарщика">${photos.map(photo => renderPhoto(photo, roaster.name)).join('')}</section>` : ''}
    ${tags}
    ${bags.length ? `<section><h2>Кофе в наличии</h2><ul>${bags.join('')}</ul></section>` : ''}
    ${shops.length ? `<section><h2>Кофейни с этим кофе</h2><ul>${shops.join('')}</ul></section>` : ''}
  </article>`;
}

export async function renderPublicPage(request) {
  const url = new URL(request.url);
  const page = url.searchParams.get('view') || url.searchParams.get('page') || 'home';
  const kind = page === 'shop' ? 'shops' : url.searchParams.get('kind');
  const excluded = ['removed-web-page', 'coffee-catalog-redirect', 'minsk', 'minsk-topic', 'city-redirect', 'collection'];
  if (excluded.includes(page)
    || (page === 'catalog' && !['shops', 'roasters'].includes(kind))
    || (page === 'address' && !['shops', 'users', 'roasters'].includes(kind))) {
    return { html: renderGonePage(), status: 410, noindex: true };
  }
  const shell = await loadSpaShell(request);
  if (page === 'home') return { html: renderHomePage(shell), status: 200 };
  if (page === 'business') return { html: renderBusinessPage(shell), status: 200 };
  if (page === 'not-found') {
    const html = replaceMeta(shell, { title: 'Страница не найдена — coffeepeek.', description: 'Запрашиваемая страница не существует.', canonical: `${SITE_URL}${url.searchParams.get('path') || '/'}`, noindex: true });
    return { html: injectContent(html, renderNotFound()), status: 404, noindex: true };
  }
  if (page === 'picks') {
    const { items, cities, ok } = await fetchAllEditorialCollections();
    if (!ok) {
      return {
        html: injectContent(replaceMeta(shell, { title: 'Подборки кофеен — coffeepeek.', description: 'Подборки кофеен временно недоступны.', canonical: `${SITE_URL}/picks`, noindex: true }), renderUnavailable()),
        status: 503,
      };
    }
    const hasFilter = url.searchParams.has('city') || url.searchParams.has('citySlug');
    const canonical = `${SITE_URL}/picks`;
    const title = 'Подборки кофеен Минска и Беларуси — coffeepeek.';
    const description = 'Тематические и городские подборки кофеен от редакции coffeepeek: спешелти, авторские маршруты, уютные места для работы и кофейные открытия.';
    const structuredData = [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonical,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: items.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.title,
            url: `${SITE_URL}${item.canonicalPath}`,
          })),
        },
      },
      breadcrumbSchema([{ name: 'coffeepeek.', item: `${SITE_URL}/` }, { name: 'Подборки', item: canonical }]),
    ];
    const html = injectSsrPayload(
      replaceMeta(shell, { title, description, canonical, noindex: hasFilter, structuredData }),
      { kind: 'picks', key: 'all', data: { items, cities } },
    );
    return { html: injectContent(html, pageLayout('Подборки coffeepeek', description, renderPicksList(items))), status: 200, noindex: hasFilter };
  }
  if (page === 'pick') {
    const slug = url.searchParams.get('slug') || '';
    const path = url.searchParams.get('path') || `/picks/${encodeURIComponent(slug)}`;
    const validSlug = /^[^/?#\\\s]+$/.test(slug);
    const result = validSlug
      ? await fetchJson(`/api/v1/editorial-collections/${encodeURIComponent(slug)}?limit=${EDITORIAL_COLLECTION_ITEM_LIMIT}`)
      : { ok: false, status: 404 };
    const data = result.body?.data;
    if (!result.ok || !data || !Array.isArray(data.items)) {
      const status = result.ok ? 503 : result.status;
      const content = status === 404 ? renderNotFound() : renderUnavailable();
      return {
        html: injectContent(replaceMeta(shell, { title: 'Подборка недоступна — coffeepeek.', description: 'Подборка coffeepeek недоступна.', canonical: `${SITE_URL}${path}`, noindex: true }), content),
        status,
        retryAfter: result.retryAfter,
        noindex: status === 404,
      };
    }
    if (typeof data.canonicalPath === 'string' && path !== data.canonicalPath) {
      return { html: '', status: 301, location: data.canonicalPath };
    }
    const canonical = `${SITE_URL}${data.canonicalPath || path}`;
    const title = `${data.title.trim()} — подборка кофеен | coffeepeek.`;
    const description = excerpt(data.description)
      || `Подборка кофеен «${data.title}» на coffeepeek: ${data.visibleShopCount ?? data.items.length} заведений с адресами, фото и отзывами.`;
    const image = resolveApiMediaUrl(data.cover?.url) || DEFAULT_IMAGE;
    const shopList = data.items.flatMap((item, index) => {
      const shopPath = entityPath({ address: item.address }, 'coffee-shops');
      return shopPath ? [{ '@type': 'ListItem', position: index + 1, name: item.name, url: `${SITE_URL}${shopPath}` }] : [];
    });
    const structuredData = [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: data.title,
        description,
        url: canonical,
        image,
        mainEntity: { '@type': 'ItemList', itemListElement: shopList },
      },
      breadcrumbSchema([
        { name: 'coffeepeek.', item: `${SITE_URL}/` },
        { name: 'Подборки', item: `${SITE_URL}/picks` },
        { name: data.title, item: canonical },
      ]),
    ];
    const html = injectSsrPayload(
      replaceMeta(shell, { title, description, canonical, type: 'article', image, structuredData }),
      { kind: 'pick', key: data.slug || slug, data },
    );
    return { html: injectContent(html, pageLayout(data.title, data.description, renderPickDetail(data))), status: 200 };
  }
  if (page === 'search' || page === 'city' || page === 'shops' || (page === 'catalog' && kind === 'shops')) {
    const isSearch = page === 'search';
    const city = page === 'city' ? cityCatalog.find(entry => entry.slug === url.searchParams.get('catalogCity')) : undefined;
    const topic = url.searchParams.get('catalogTopic');
    const cityTopic = city && topic ? cityTopics.find(entry => entry.path === `/cities/${city.slug}/${topic}`) : undefined;
    const basePath = isSearch ? '/search' : cityTopic?.path || (city ? `/cities/${city.slug}` : '/shops');
    const rawPage = isSearch ? '1' : url.searchParams.get('catalogPage') ?? '1';
    const current = Number(rawPage);
    const validPage = /^[1-9]\d*$/.test(rawPage) && Number.isSafeInteger(current) && current <= shopCatalog.maxPage;
    const canonicalPath = validPage && current > 1 ? `${basePath}/page/${current}` : basePath;
    const canonical = `${SITE_URL}${canonicalPath}`;
    const errorPage = (status, retryAfter) => {
      const title = status === 404 ? 'Страница не найдена' : 'Каталог временно недоступен';
      return { html: injectContent(replaceMeta(shell, { title: `${title} — coffeepeek.`, description: title, canonical, noindex: true }),
        status === 404 ? renderNotFound() : renderUnavailable()), status, noindex: true, retryAfter };
    };
    if (!validPage || (page === 'city' && (!city || (topic && !cityTopic)))) return errorPage(404);
    const pageParam = url.searchParams.get('page');
    if (!isSearch && pageParam && /^[1-9]\d*$/.test(pageParam) && !url.searchParams.has('catalogPage')
        && !shopCatalog.filterKeys.some(key => key !== 'page' && url.searchParams.has(key))) {
      const legacyPage = Number(pageParam);
      if (legacyPage > shopCatalog.maxPage) return errorPage(404);
      const tracking = new URLSearchParams([...url.searchParams].filter(([key]) => key.startsWith('utm_')));
      const target = legacyPage === 1 ? basePath : `${basePath}/page/${legacyPage}`;
      return { html: '', status: 308, location: tracking.size ? `${target}?${tracking}` : target };
    }
    const hasFilter = shopCatalog.filterKeys.some(key => url.searchParams.has(key) && !(key === 'page' && pageParam === page));
    if (!isSearch && url.searchParams.get('catalogPage') === '1' && !hasFilter) {
      return { html: '', status: 308, location: basePath };
    }
    const filters = city ? { city: city.slug, ...cityTopic?.filters } : {};
    const result = await fetchJson('/api/v1/coffee-shops/search', {
      body: { filters, sort: filters.origin ? 'distance_asc' : 'recommended', page: current, pageSize: shopCatalog.pageSize },
    });
    const data = result.body?.data;
    if (!result.ok || !Array.isArray(data?.items) || !Number.isInteger(data.totalPages) || data.totalPages < 0) {
      return errorPage(result.status >= 500 ? result.status : 503, result.retryAfter);
    }
    if ((current > 1 && (current > data.totalPages || !data.items.length)) || (city && !data.items.length)) return errorPage(404);
    const cityHeading = city ? `Кофейни ${city.genitive}` : '';
    const heading = isSearch ? 'Поиск кофеен и обжарщиков' : cityTopic?.heading || cityHeading || shopCatalog.heading;
    const baseTitle = isSearch ? 'Поиск кофеен и обжарщиков Минска и Беларуси'
      : cityTopic?.title || (city ? `${cityHeading} — адреса, меню и отзывы` : shopCatalog.title);
    const title = `${baseTitle}${current > 1 ? ` — страница ${current}` : ''} | coffeepeek.`;
    const description = cityTopic?.description || (city ? `${cityHeading}: адреса, фото, меню и отзывы. ${city.guide}` : shopCatalog.description);
    const noindex = isSearch || hasFilter;
    const shops = data.items.flatMap(shop => {
      const path = entityPath(shop, 'coffee-shops');
      return path ? [{ shop, path }] : [];
    });
    const structuredData = noindex ? undefined : [
      {
        '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: canonical,
        mainEntity: { '@type': 'ItemList', itemListElement: shops.map(({ shop, path }, index) => ({
          '@type': 'ListItem', position: (current - 1) * shopCatalog.pageSize + index + 1, name: shop.name, url: `${SITE_URL}${path}`,
        })) },
      },
      breadcrumbSchema([
        { name: 'coffeepeek.', item: `${SITE_URL}/` },
        ...(basePath !== '/shops' ? [{ name: 'Каталог кофеен', item: `${SITE_URL}/shops` }] : []),
        ...(cityTopic ? [{ name: cityHeading, item: `${SITE_URL}/cities/${city.slug}` }] : []),
        { name: heading, item: `${SITE_URL}${basePath}` },
        ...(current > 1 ? [{ name: `Страница ${current}`, item: canonical }] : []),
      ]),
    ];
    const shopLinks = shops.map(({ shop, path }) =>
      `<li><a href="${escapeHtml(path)}">${escapeHtml(shop.name)}</a>${shop.addressLine ? ` — ${escapeHtml(shop.addressLine)}` : ''}</li>`).join('');
    const body = `<nav aria-label="Разделы каталога"><a href="/shops">Каталог</a> · <a href="/picks">Подборки</a> · <a href="/roasters">Обжарщики</a> · <a href="/map">Карта кофеен</a></nav>
      ${cityTopic ? `<p>${escapeHtml(cityTopic.guide)}</p>` : ''}
      <section><h2>Адреса кофеен</h2>${shopLinks ? `<ul>${shopLinks}</ul>` : '<p>Список кофеен обновляется.</p>'}</section>
      ${isSearch ? '' : renderCatalogPagination(basePath, current, Math.min(data.totalPages, shopCatalog.maxPage))}
      ${city ? renderTopicLinks(city) : ''}
      ${renderCityLinks()}`;
    let html = replaceMeta(shell, { title, description, canonical, noindex, structuredData });
    if (!hasFilter) html = injectSsrPayload(html, { kind: 'shops-list', key: canonicalPath, data });
    return { html: injectContent(html, pageLayout(heading, description, body)), status: 200, noindex };
  }
  if (page === 'roasters' || (page === 'catalog' && kind === 'roasters')) {
    const canonical = `${SITE_URL}/roasters`;
    const hasFilter = ['q', 'filters', 'tags', 'sort'].some(key => url.searchParams.has(key));
    const result = await fetchJson('/api/roasters');
    const items = result.body?.data;
    if (!result.ok || !Array.isArray(items)) {
      return {
        html: injectContent(replaceMeta(shell, { title: 'Обжарщики кофе — coffeepeek.', description: 'Список обжарщиков временно недоступен.', canonical, noindex: true }), renderUnavailable()),
        status: result.status || 503,
        retryAfter: result.retryAfter,
      };
    }
    const title = 'Обжарщики кофе — ассортимент, кофейни и контакты | coffeepeek.';
    const description = 'Обжарщики спешелти кофе на coffeepeek: кофейни, где варят их зерно, особенности обжарки и контакты.';
    const listItems = items.flatMap((roaster, index) => {
      const roasterPath = entityPath(roaster, 'roasters');
      return roasterPath ? [{ '@type': 'ListItem', position: index + 1, name: roaster.name, url: `${SITE_URL}${roasterPath}` }] : [];
    });
    const structuredData = [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonical,
        mainEntity: { '@type': 'ItemList', itemListElement: listItems },
      },
      breadcrumbSchema([{ name: 'coffeepeek.', item: `${SITE_URL}/` }, { name: 'Обжарщики', item: canonical }]),
    ];
    const links = items.flatMap(roaster => {
      const roasterPath = entityPath(roaster, 'roasters');
      return roasterPath ? [`<li><a href="${escapeHtml(roasterPath)}">${escapeHtml(roaster.name)}</a></li>`] : [];
    }).join('');
    const body = `<nav aria-label="Разделы"><a href="/search">Кофейни</a> · <a href="/picks">Подборки</a> · <a href="/map">Карта</a></nav>
      <section><h2>Обжарщики кофе</h2>${links ? `<ul>${links}</ul>` : '<p>Список обжарщиков пуст.</p>'}</section>`;
    let html = replaceMeta(shell, { title, description, canonical, noindex: hasFilter, structuredData });
    if (!hasFilter) html = injectSsrPayload(html, { kind: 'roasters-list', key: 'all', data: items });
    return { html: injectContent(html, pageLayout('Обжарщики кофе', description, body)), status: 200, noindex: hasFilter };
  }
  if (page === 'map') {
    const canonical = `${SITE_URL}/map`;
    const hasCoords = url.searchParams.has('lat') || url.searchParams.has('lon') || url.searchParams.has('shop') || url.searchParams.has('wave') || url.searchParams.has('city');
    const title = 'Карта кофеен Минска и Беларуси — coffeepeek.';
    const description = 'Интерактивная карта кофеен Минска и Беларуси на coffeepeek: кофейные зоны, волны кофе, адреса, часы работы и отзывы посетителей.';
    const structuredData = [
      { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonical, inLanguage: 'ru-BY' },
      breadcrumbSchema([{ name: 'coffeepeek.', item: `${SITE_URL}/` }, { name: 'Карта кофеен', item: canonical }]),
    ];
    const body = `<p>Используйте карту для поиска кофеен рядом, просмотра кофейных зон и перехода к карточкам заведений.</p>
      <nav aria-label="Разделы"><a href="/search">Список кофеен</a> · <a href="/picks">Подборки</a> · <a href="/roasters">Обжарщики</a></nav>`;
    const html = replaceMeta(shell, { title, description, canonical, noindex: hasCoords, structuredData });
    return { html: injectContent(html, pageLayout('Карта кофеен', description, body)), status: 200, noindex: hasCoords };
  }
  // A read-only viewer for bag links, not a restored public coffee catalog.
  if (page === 'coffee') {
    const slug = url.searchParams.get('slug') || '';
    const path = `/coffees/${encodeURIComponent(slug)}`;
    const alias = canonicalAliases[path];
    if (alias) return { html: '', status: 301, location: alias };
    const result = slug && !/[/?#\\\s]/.test(slug)
      ? await fetchJson(`/api/v1/coffees/${encodeURIComponent(slug)}`)
      : { ok: false, status: 404 };
    const data = result.body?.data;
    const canonicalPath = entityPath(data, 'coffees');
    if (!result.ok || !canonicalPath || !data?.name) {
      const status = result.status === 404 ? 404 : 503;
      const title = status === 404 ? 'Кофе не найден' : 'Карточка кофе временно недоступна';
      const html = replaceMeta(shell, { title, description: title, canonical: SITE_URL + path, noindex: true });
      return { html: injectContent(html, status === 404 ? renderNotFound() : renderUnavailable()), status, noindex: true, retryAfter: result.retryAfter };
    }
    if (path !== canonicalPath) return { html: '', status: 301, location: canonicalPath };
    const description = excerpt(data.description) || `Кофе «${data.name}» на coffeepeek.`;
    const title = `${data.name} — coffeepeek.`;
    const html = injectSsrPayload(replaceMeta(shell, {
      title, description, canonical: SITE_URL + canonicalPath, noindex: true,
    }), { kind: 'coffee', key: slug, data });
    const roasterPath = entityPath(data.roaster, 'roasters');
    const roaster = roasterPath
      ? `<a href="${escapeHtml(roasterPath)}">${escapeHtml(data.roaster.name)}</a>` : '';
    return { html: injectContent(html, pageLayout(data.name, description, roaster)), status: 200, noindex: true, noStore: true };
  }
  if (page === 'check-in') {
    const id = url.searchParams.get('id') || '';
    const canonical = `${SITE_URL}/check-ins/${encodeURIComponent(id)}`;
    const result = CHECK_IN_ID.test(id) ? await fetchJson(`/api/v1/check-ins/${id}`) : { ok: false, status: 404 };
    const checkIn = result.body?.data;
    if (!result.ok || !checkIn || !isPublicCheckIn(checkIn)) {
      const status = result.ok ? checkIn ? 404 : 503 : result.status;
      const content = status === 404 ? renderCheckInNotFound() : renderUnavailable();
      return { html: injectContent(replaceMeta(shell, { title: 'Публикация недоступна — coffeepeek.', description: 'Публикация coffeepeek недоступна.', canonical, noindex: true }), content), status, retryAfter: result.retryAfter, noindex: status === 404 };
    }
    const title = checkInTitle(checkIn);
    const description = checkInDescription(checkIn, title);
    const image = checkInImage(checkIn);
    const html = injectSsrPayload(
      replaceMeta(shell, { title: `${title} — coffeepeek.`, description, canonical, type: 'article', noindex: true, ...image }),
      { kind: 'check-in', id, data: checkIn },
    );
    return { html: injectContent(html, renderCheckIn(checkIn, title, description, image.image)), status: 200, noindex: true };
  }
  if (!['shop', 'address'].includes(page) || !['shops', 'users', 'roasters'].includes(kind)) return { html: '', status: 400 };
  const segment = page === 'shop' ? url.searchParams.get('shopId') || '' : url.searchParams.get('segment') || '';
  const prefix = kind === 'users' ? 'users' : kind === 'roasters' ? 'roasters' : 'coffee-shops';
  const path = url.searchParams.get('path') || `/${prefix}/${encodeURIComponent(segment)}`;
  const endpoint = kind === 'users'
    ? `/api/Users/by-slug/${encodeURIComponent(segment)}`
    : kind === 'roasters'
      ? `/api/Roasters/by-slug/${encodeURIComponent(segment)}`
      : `/api/CoffeeShops/by-slug/${encodeURIComponent(segment)}`;
  const result = await fetchJson(endpoint, { direct: kind === 'users' });
  const data = result.body?.data;
  const address = kind === 'users' ? result.body?.address : data?.address;
  if (!result.ok || !data || !address || !entityPath({ address }, prefix)) {
    const status = result.ok ? 503 : result.status;
    const content = status === 404 ? renderNotFound() : renderUnavailable();
    return { html: injectContent(replaceMeta(shell, { title: 'coffeepeek.', description: 'Публичная страница coffeepeek', canonical: `${SITE_URL}${path}`, noindex: true }), content), status, retryAfter: result.retryAfter, noindex: status === 404 };
  }
  const fromCheckInQr = kind === 'shops' && url.searchParams.get('checkin') === '1';
  if (path !== address.canonicalPath) {
    // A printed QR outlives a renamed café, so the reader must still land on the check-in page.
    return fromCheckInQr
      ? { html: '', status: 302, location: `${address.canonicalPath}?checkin=1` }
      : { html: '', status: 301, location: address.canonicalPath };
  }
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
    // The QR carries a code that changes every minute: caching such addresses would only fill the cache.
    return fromCheckInQr
      ? { html: injectContent(html, renderCheckInQr(data, address.canonicalPath)), status: 200, noStore: true }
      : { html: injectContent(html, renderShopDetails(data)), status: 200 };
  }
  if (kind === 'roasters') {
    const title = `${data.name || 'Обжарщик'} — обжарщик кофе, кофейни и контакты | coffeepeek.`;
    const about = typeof data.about === 'string' ? data.about.trim() : '';
    const description = excerpt(about) || `Обжарщик кофе «${data.name || 'coffeepeek'}»: кофейни, где представлено зерно, и контакты на coffeepeek.`;
    const website = safeWebsite(data.contact?.siteLink);
    const instagram = data.contact?.instagramLink ? safeWebsite(data.contact.instagramLink) : '';
    const sameAs = [website, instagram].filter(Boolean);
    const structuredData = [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: data.name,
        description,
        url: canonical,
        image: image !== DEFAULT_IMAGE ? image : undefined,
        ...(sameAs.length ? { sameAs } : {}),
      },
      breadcrumbSchema([
        { name: 'coffeepeek.', item: `${SITE_URL}/` },
        { name: 'Обжарщики', item: `${SITE_URL}/roasters` },
        { name: data.name || 'Обжарщик', item: canonical },
      ]),
    ];
    const html = injectSsrPayload(
      replaceMeta(shell, { title, description, canonical, image, structuredData }),
      { kind: 'roasters', segment: address.slug, address, data },
    );
    return { html: injectContent(html, pageLayout(data.name || 'Обжарщик', about, renderRoasterDetails(data))), status: 200, noStore: true };
  }
  const title = data.userName || 'coffeepeek';
  const about = typeof data.about === 'string' ? data.about.trim() : '';
  const description = about || `Публичный профиль ${title} в coffeepeek${data.checkInCount > 0 ? `: чекинов — ${data.checkInCount}` : ''}.`;
  const thinProfile = Boolean(data.isBlockedByViewer) || !(data.checkInCount > 1);
  const checkIns = data.isBlockedByViewer ? '' : await renderProfileCheckIns(address.slug);
  const html = injectSsrPayload(
    replaceMeta(shell, { title: `${title} — coffeepeek.`, description, canonical, image, noindex: thinProfile }),
    { kind: 'users', segment: address.slug, address, data },
  );
  return {
    html: injectContent(html, pageLayout(title, about || description, `${image !== DEFAULT_IMAGE ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" class="sr-avatar">` : ''}<p>Чекинов: ${escapeHtml(data.checkInCount)}</p>${checkIns}`)),
    status: 200,
    noindex: thinProfile,
  };
}

export default {
  async fetch(request) {
    try {
      const { html, status, location, retryAfter, noindex, noStore } = await renderPublicPage(request);
      const robotsHeader = status === 404 || status === 410 ? 'noindex' : noindex ? 'noindex, follow' : undefined;
      return new Response(html, {
        status,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': status === 200 && !noStore ? 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' : 'no-store',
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
