import { buildShopMetadata, getShopTitle, renderShopOpeningHours } from '../src/seo/shopMetadata.mjs';
import business from '../src/content/business.json' with { type: 'json' };

const SITE_URL = 'https://coffeepeek.by';
const DEFAULT_API_URL = 'https://api.coffeepeek.by';
const DEFAULT_IMAGE = `${SITE_URL}/favicon/android-chrome-512x512.png`;
const HOME_TITLE = 'CoffeePeek — твой кофейный гид';
const HOME_DESCRIPTION = 'CoffeePeek — приложение для знакомства с кофейнями и кофе. Адреса, меню, фотографии, оценки и впечатления кофейного сообщества.';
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
    .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', () => `    ${tags}\n</head>`);
}

// Mirrors the React pages' first screen (same tokens and sizes), because visitors see it until React takes over.
const SERVER_STYLES = `<style>
#server-rendered-content{--bg:#1A1412;--text:#fff;--muted:#A39E93;--border:#3D2F28;--surface:#2D241F;min-height:100vh;background:var(--bg);color:var(--text);font-family:'Manrope',sans-serif;overflow-wrap:anywhere}
[data-theme="light"] #server-rendered-content{--bg:#FAFAF9;--text:#1C1917;--muted:#57534E;--border:#E7E5E4;--surface:#fff}
.sr-header{border-bottom:1px solid var(--border)}
.sr-header>div{display:flex;align-items:center;justify-content:space-between;box-sizing:border-box;height:64px;max-width:1280px;margin:0 auto;padding:0 16px}
.sr-logo{display:flex;align-items:center;gap:8px;font-weight:700;color:var(--text);text-decoration:none}
.sr-app{display:flex;align-items:center;min-height:44px;padding:0 20px;border-radius:999px;background:#EAB308;color:#1A1412;font-weight:600;text-decoration:none}
.sr-main{max-width:1120px;margin:0 auto;padding:32px 16px 72px;line-height:1.55}
.sr-main h1{margin:0 0 12px;font-size:clamp(28px,5vw,44px);line-height:1.15;font-weight:800}
.sr-main h2{margin:28px 0 12px;font-size:20px;font-weight:700}
.sr-main ul{margin:0;padding:0;list-style:none}
.sr-main li{padding:4px 0}
.sr-main a:not(.sr-address){color:#EAB308}
[data-theme="light"] .sr-main a:not(.sr-address){color:#A16207}
.sr-intro{margin:0 0 24px;color:var(--muted);font-size:16px;white-space:pre-line}
.sr-shop{padding-top:0}
.sr-hero{position:relative;height:340px;margin:0 -16px 20px;overflow:hidden;border-radius:0 0 24px 24px;background:#2D241F;color:#fff}
.sr-hero img{width:100%;height:100%;object-fit:cover}
.sr-hero:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.2),transparent 30%,rgba(0,0,0,.12) 48%,rgba(0,0,0,.8))}
.sr-hero>div{position:absolute;z-index:1;left:20px;right:20px;bottom:20px}
.sr-hero h1{margin:0;font-size:28px;letter-spacing:-.025em}
.sr-address{display:flex;align-items:center;min-height:44px;font-size:14px;color:#fff;text-decoration:none}
.sr-photo{display:block;max-width:100%;max-height:640px;border-radius:16px;margin:0 0 24px}
.sr-avatar{width:88px;height:88px;border-radius:50%;object-fit:cover}
@media(min-width:768px){.sr-hero{height:420px;margin:0 0 24px;border-radius:28px}.sr-hero h1{font-size:36px}}
</style>`;

function serverContent(content, showHeader) {
  return `<div id="server-rendered-content">${SERVER_STYLES}
    ${showHeader ? '<header class="sr-header"><div><a href="/" class="sr-logo" aria-label="CoffeePeek"><img src="/logo/logo-160.webp" alt="" width="40" height="40" style="object-fit:contain"><span>Coffee<span style="color:#EAB308">Peek</span></span></a><a href="/download" class="sr-app">Приложение</a></div></header>' : ''}
    ${content}
  </div>`;
}

function injectContent(html, content, { showHeader = true, pageData } = {}) {
  // Функции-замены: `$&` / `$'` / "$`" в названиях кофеен иначе раскрываются в куски шаблона.
  // CSS shows this content instead of #root until React commits the page (ServerContentSwap).
  const data = pageData ? `<script type="application/json" id="page-data">${JSON.stringify(pageData).replaceAll('<', '\\u003c')}</script>` : '';
  return html.replace('<div id="root"></div>', () => `${serverContent(content, showHeader)}<div id="root"></div>${data}`);
}

function pageLayout(title, intro, body, { hero } = {}) {
  return `<main class="sr-main${hero ? ' sr-shop' : ''}">
    ${hero || `<h1>${escapeHtml(title)}</h1>`}
    ${intro ? `<p class="sr-intro">${escapeHtml(intro)}</p>` : ''}
    ${body}
  </main>`;
}

function renderHome() {
  return pageLayout(
    'CoffeePeek — твой кофейный гид',
    'Находите кофейни, узнавайте о кофе и делитесь впечатлениями в приложении CoffeePeek.',
    `<section><h2>Кофейный город в одном приложении</h2><p>Карта кофеен, меню, фотографии, оценки и чекины помогают выбрать место для следующей чашки.</p></section>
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
      ${shop.checkInCount ? `<p><strong>Рейтинг:</strong> ${escapeHtml(shop.rating)} из 5 · ${escapeHtml(shop.checkInCount)} чекинов</p>` : '<p>Пока без чекинов</p>'}
      ${coordinates ? `<p>${coordinates}</p>` : ''}
      ${renderShopOpeningHours(shop, escapeHtml)}
      ${photos.length > 1 ? `<section aria-label="Фотографии кофейни">${photos.slice(1).map(photo => renderPhoto(photo, shop.name)).join('')}</section>` : ''}
      ${features}
      ${menu}
      ${renderEntityNames(shop.roasters, 'Обжарщики')}
      ${renderEntityNames(shop.beans, 'Кофе')}
      ${renderPublicCheckIns(shop.checkIns)}
    </article>`,
    { hero },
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

function jsonLd(value) {
  return `<script type="application/ld+json">${JSON.stringify(value).replaceAll('<', '\\u003c')}</script>`;
}

export function renderHomePage(shell) {
  const html = replaceMeta(shell, {
    title: HOME_TITLE, description: HOME_DESCRIPTION, canonical: `${SITE_URL}/`,
    structuredData: {
      '@context': 'https://schema.org', '@type': 'WebSite', name: 'CoffeePeek',
      url: `${SITE_URL}/`, description: HOME_DESCRIPTION, inLanguage: 'ru-BY', image: DEFAULT_IMAGE,
    },
  });
  return injectContent(html, renderHome());
}

export function renderStaticSeoPage(shell, { title, description, path }) {
  return replaceMeta(shell, {
    title,
    description,
    canonical: `${SITE_URL}${path}`,
  });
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
    title: `CoffeePeek | ${business.title}`, description: business.description, canonical: `${SITE_URL}/business`,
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

function checkInTitle(checkIn) {
  const author = checkIn.username || 'Пользователь';
  return checkIn.kind === 'Home' ? `Кофе дома — ${author}` : `${author} в «${checkIn.shopName || 'кофейне'}»`;
}

function checkInDescription(checkIn, title) {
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
      ${image !== DEFAULT_IMAGE ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" class="sr-photo" fetchpriority="high">` : ''}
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
    return { html: '', status: 301, location: '/' };
  }
  const shell = await loadSpaShell(request);
  if (page === 'home') return { html: renderHomePage(shell), status: 200 };
  if (page === 'business') return { html: renderBusinessPage(shell), status: 200 };
  if (page === 'not-found') {
    const html = replaceMeta(shell, { title: 'Страница не найдена — CoffeePeek', description: 'Запрашиваемая страница не существует.', canonical: `${SITE_URL}${url.searchParams.get('path') || '/'}`, noindex: true });
    return { html: injectContent(html, renderNotFound()), status: 404 };
  }
  if (page === 'check-in') {
    const id = url.searchParams.get('id') || '';
    const canonical = `${SITE_URL}/check-ins/${encodeURIComponent(id)}`;
    const result = CHECK_IN_ID.test(id) ? await fetchJson(`/api/v1/check-ins/${id}`) : { ok: false, status: 404 };
    const checkIn = result.body?.data;
    if (!result.ok || !checkIn || !isPublicCheckIn(checkIn)) {
      const status = result.ok ? checkIn ? 404 : 503 : result.status;
      const content = status === 404 ? renderCheckInNotFound() : renderUnavailable();
      return { html: injectContent(replaceMeta(shell, { title: 'Публикация недоступна — CoffeePeek', description: 'Публикация CoffeePeek недоступна.', canonical, noindex: true }), content), status, retryAfter: result.retryAfter };
    }
    const title = checkInTitle(checkIn);
    const description = checkInDescription(checkIn, title);
    const image = checkInImage(checkIn);
    const html = replaceMeta(shell, { title: `${title} — CoffeePeek`, description, canonical, type: 'article', ...image });
    return { html: injectContent(html, renderCheckIn(checkIn, title, description, image.image), { pageData: { kind: 'check-ins', id, body: result.body } }), status: 200 };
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
    return { html: injectContent(replaceMeta(shell, { title: 'CoffeePeek', description: 'Публичная страница CoffeePeek', canonical: `${SITE_URL}${path}`, noindex: true }), content), status, retryAfter: result.retryAfter };
  }
  if (path !== address.canonicalPath) return { html: '', status: 301, location: address.canonicalPath };
  const canonical = SITE_URL + address.canonicalPath;
  const image = pageImage(data);
  if (kind === 'shops') {
    const { title, description, structuredData } = buildShopMetadata(data, canonical);
    const html = replaceMeta(shell, { title: 'CoffeePeek | ' + title, description, canonical, type: 'business.business', image, structuredData: { ...structuredData, image } });
    const publicData = Array.isArray(data.checkIns) ? { ...data, checkIns: data.checkIns.filter(isPublicCheckIn) } : data;
    return { html: injectContent(html, renderShopDetails(data), { pageData: { kind, id: segment, body: { ...result.body, data: publicData } } }), status: 200 };
  }
  const title = data.userName || 'CoffeePeek';
  const checkIns = data.isBlockedByViewer ? '' : await renderProfileCheckIns(address.slug);
  const html = replaceMeta(shell, { title: `${title} — CoffeePeek`, description: data.about || title, canonical, image });
  return { html: injectContent(html, pageLayout(title, data.about, `${safeWebsite(image) && image !== DEFAULT_IMAGE ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" class="sr-avatar">` : ''}<p>Чекинов: ${escapeHtml(data.checkInCount)}</p>${checkIns}`), { pageData: { kind, id: segment, body: result.body } }), status: 200 };
}

export default {
  async fetch(request) {
    try {
      const { html, status, location, retryAfter } = await renderPublicPage(request);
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
          ...(status === 404 ? { 'X-Robots-Tag': 'noindex' } : {}),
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
