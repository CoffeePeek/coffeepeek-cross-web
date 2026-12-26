import { fetchAllEditorialCollections, fetchJson } from './public-page.mjs';

import minsk from '../src/constants/minskCatalog.json' with { type: 'json' };
import extraTopics from '../src/seo/cityTopics.json' with { type: 'json' };
import cityCatalog from '../src/seo/cityCatalog.json' with { type: 'json' };

const SITE_URL = 'https://coffeepeek.by';
const escapeXml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

function formatLastMod(item) {
  for (const raw of [item?.publicContentUpdatedAtUtc, item?.updatedAtUtc, item?.lastModifiedAtUtc, item?.publishedAtUtc]) {
    if (typeof raw !== 'string') continue;
    const value = raw.trim();
    const day = value.match(/^(\d{4}-\d{2}-\d{2})(?:$|T)/)?.[1];
    if (!day) continue;
    const time = Date.parse(value);
    const midnight = new Date(`${day}T00:00:00Z`);
    if (Number.isFinite(time) && time <= Date.now() && midnight.toISOString().slice(0, 10) === day) return new Date(time).toISOString().slice(0, 10);
  }
  return '';
}

export async function renderSitemap() {
  const entries = new Map(
    ['/', '/picks', '/shops', '/roasters', '/map', '/business', '/support', '/privacy', '/terms', '/download']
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

  const visibleCities = new Set();
  const minskTags = new Set();
  let page = 1;
  let totalPages = 1;
  do {
    const result = await fetchJson('/api/v1/coffee-shops/search', { body: { filters: {}, page, pageSize: 100 } });
    if (!result.ok) throw new Error('Public cafe pages unavailable');
    const data = result.body?.data;
    totalPages = data?.totalPages;
    if (!Number.isInteger(totalPages) || totalPages < 0 || totalPages > 500) throw new Error('Invalid public cafe pagination');
    addItems(data?.items, '/coffee-shops/');
    for (const item of data.items) {
      if (item?.city?.slug) visibleCities.add(item.city.slug);
      if (item?.city?.slug === 'minsk' && Array.isArray(item.tags)) {
        for (const tag of item.tags) if (tag?.slug) minskTags.add(tag.slug);
      }
    }
    page++;
  } while (page <= totalPages);

  for (const { slug } of cityCatalog) {
    if (visibleCities.has(slug)) entries.set(`${SITE_URL}/cities/${slug}`, '');
  }

  if (visibleCities.has('minsk')) {
    for (const topic of Object.values(minsk.collections)) {
      if (topic.filters.tags?.every(tag => minskTags.has(tag))) entries.set(SITE_URL + topic.path, '');
    }
    const specialty = minsk.collections.specialty;
    const probe = await fetchJson('/api/v1/coffee-shops/search', {
      body: { filters: { city: 'minsk', ...specialty.filters }, page: 1, pageSize: 1 },
      signal: AbortSignal.timeout(3000),
    });
    if (probe.ok && probe.body?.data?.items?.length) entries.set(SITE_URL + specialty.path, '');
  }

  const topics = await Promise.all(extraTopics.topics.map(async ({ path, filters }) => {
    const city = path.split('/')[2];
    if (!visibleCities.has(city)) return '';
    const probe = await fetchJson('/api/v1/coffee-shops/search', {
      body: { filters: { city, ...filters }, page: 1, pageSize: 1 },
      signal: AbortSignal.timeout(3000),
    });
    return probe.ok && probe.body?.data?.totalItems >= extraTopics.minimumShops ? path : '';
  }));
  for (const path of topics) if (path) entries.set(SITE_URL + path, '');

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
