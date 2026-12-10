import { fetchAllEditorialCollections, fetchJson } from './public-page.mjs';

const SITE_URL = 'https://coffeepeek.by';
const escapeXml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

function formatLastMod(item) {
  const raw = item?.updatedAtUtc || item?.lastModifiedAtUtc || item?.publishedAtUtc;
  if (typeof raw !== 'string') return '';
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

export async function renderSitemap() {
  const entries = new Map(
    ['/', '/picks', '/search', '/shops', '/roasters', '/map', '/business', '/support', '/privacy', '/terms', '/download']
      .map(path => [SITE_URL + path, '']),
  );
  const addItems = (items, prefix) => {
    if (!Array.isArray(items)) throw new Error('Invalid public catalog');
    for (const item of items) {
      const path = item.address?.canonicalPath ?? item.canonicalPath;
      if (path == null && prefix === '/roasters/') continue;
      if (typeof path !== 'string' || !path.startsWith(prefix) || !path.slice(prefix.length) || /[/?#\\]/.test(path.slice(prefix.length))) {
        throw new Error('Invalid canonical path');
      }
      const url = new URL(path, SITE_URL);
      if (url.origin !== SITE_URL || !url.pathname.startsWith(prefix) || !url.pathname.slice(prefix.length)) {
        throw new Error('Invalid canonical origin');
      }
      const lastmod = formatLastMod(item);
      const previous = entries.get(url.href) || '';
      entries.set(url.href, lastmod > previous ? lastmod : previous);
      if (entries.size > 50000) throw new Error('A sitemap index is required above 50,000 URLs');
    }
  };

  let page = 1;
  let totalPages = 1;
  do {
    const result = await fetchJson('/api/v1/coffee-shops/search', { body: { filters: {}, page, pageSize: 100 } });
    if (!result.ok) throw new Error('Public cafe pages unavailable');
    const data = result.body?.data;
    totalPages = data?.totalPages;
    if (!Number.isInteger(totalPages) || totalPages < 0 || totalPages > 500) throw new Error('Invalid public cafe pagination');
    addItems(data?.items, '/coffee-shops/');
    page++;
  } while (page <= totalPages);

  const editorial = await fetchAllEditorialCollections({ strict: true });
  addItems(editorial.items, '/picks/');

  const roastersResult = await fetchJson('/api/roasters');
  if (!roastersResult.ok || !Array.isArray(roastersResult.body?.data)) {
    throw new Error('Public roasters unavailable');
  }
  addItems(roastersResult.body.data, '/roasters/');

  const lines = [...entries].map(([url, lastmod]) =>
    `  <url><loc>${escapeXml(url)}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>`;
}

export default {
  async fetch() {
    try {
      return new Response(await renderSitemap(), { headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=300',
        'X-Content-Type-Options': 'nosniff',
      } });
    } catch {
      return new Response('Sitemap is temporarily unavailable', { status: 503, headers: {
        'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60',
      } });
    }
  },
};
