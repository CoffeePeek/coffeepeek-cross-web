import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/sitemap.mjs';

const item = (canonicalPath, extra = {}) => ({ address: { canonicalPath }, ...extra });
const publicFetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, 'https://api.coffeepeek.by');
  assert.equal(init.headers.Authorization, undefined);
  if (url.pathname === '/api/Catalogs/cities') {
    return Response.json({ isSuccess: true, data: [item('/cities/minsk')] });
  }
  if (url.pathname === '/api/v1/editorial-collections') {
    if (url.searchParams.get('citySlug') === 'minsk') {
      return Response.json({
        isSuccess: true,
        data: { items: [{ canonicalPath: '/picks/minsk-first', slug: 'minsk-first', publishedAtUtc: '2026-12-03T10:00:00Z' }] },
      });
    }
    return Response.json({
      isSuccess: true,
      data: { items: [{ canonicalPath: '/picks/mova', slug: 'mova', publishedAtUtc: '2026-12-02T10:00:00Z' }] },
    });
  }
  if (url.pathname === '/api/roasters') {
    return Response.json({ isSuccess: true, data: [item('/roasters/roast'), { address: { canonicalPath: null } }] });
  }
  assert.equal(url.pathname, '/api/v1/coffee-shops/search');
  assert.equal(init.method, 'POST');
  const body = JSON.parse(init.body);
  if (body.filters.type === 'specialty') {
    assert.deepEqual(body, { filters: { city: 'minsk', type: 'specialty' }, page: 1, pageSize: 1 });
    return Response.json({ isSuccess: true, data: { items: [item('/coffee-shops/shop-1')] } });
  }
  if (body.filters.origin) {
    assert.equal(body.filters.city, 'minsk');
    const nemiga = body.filters.origin.latitude === 53.90584;
    const vostok = body.filters.origin.latitude === 53.93445;
    return Response.json({ isSuccess: true, data: { items: [item('/coffee-shops/shop-1')], totalItems: nemiga ? 5 : vostok ? 4 : 0 } });
  }
  assert.deepEqual(body, { filters: {}, page: body.page, pageSize: 100 });
  const path = `/coffee-shops/shop-${body.page}`;
  return Response.json({
    isSuccess: true,
    data: {
      totalPages: 2,
      items: [
        item(path, body.page === 1 ? { city: { slug: 'minsk' }, tags: [{ slug: 'laptop-friendly' }], updatedAtUtc: '2026-12-08T14:20:00Z' } : {}),
        item(path),
        item('/coffee-shops/roast&coffee'),
      ],
    },
  });
};

async function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try { await run(); } finally { globalThis.fetch = original; }
}

test('sitemap includes informational, discovery hubs, shops, picks, and roasters without check-ins or profiles', async () => {
  const calls = [];
  await withFetch(async (...args) => { calls.push(args); return publicFetch(...args); }, async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.match(response.headers.get('Cache-Control'), /s-maxage=300/);
    const xml = await response.text();
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    for (const path of [
      '/', '/picks', '/shops', '/cities/minsk', '/cities/minsk/specialty', '/cities/minsk/laptop-friendly', '/roasters', '/map', '/business', '/support', '/privacy', '/terms', '/download',
      '/coffee-shops/shop-1', '/coffee-shops/shop-2', '/picks/minsk-first', '/picks/mova', '/roasters/roast',
    ]) {
      assert.ok(xml.includes(`<loc>https://coffeepeek.by${path}</loc>`), path);
    }
    assert.ok(xml.includes('<url><loc>https://coffeepeek.by/coffee-shops/shop-1</loc><lastmod>2026-12-08</lastmod></url>'));
    assert.ok(xml.includes('<url><loc>https://coffeepeek.by/picks/minsk-first</loc><lastmod>2026-12-03</lastmod></url>'));
    assert.ok(xml.includes('<loc>https://coffeepeek.by/cities/minsk/metro/nemiga</loc>'));
    assert.doesNotMatch(xml, /metro\/vostok|cities\/grodno/);
    assert.equal(xml.match(/roast&amp;coffee/g)?.length, 1);
    assert.doesNotMatch(xml, /<loc>https:\/\/coffeepeek\.by\/coffees<\/loc>/);
    assert.doesNotMatch(xml, /\/check-ins\/|\/users\/|\/login|\/settings|\/api\/|\/feed<|\/search<|\/coffees\/|undefined|null/);
  });
});

test('an API failure returns an uncached 503 instead of a partial sitemap', async () => {
  await withFetch(async () => new Response(null, { status: 503 }), async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Retry-After'), '60');
    assert.doesNotMatch(await response.text(), /<urlset/);
  });
});

for (const totalPages of [undefined, -1, 501, '2']) {
  test(`invalid pagination (${totalPages}) does not publish an incomplete sitemap`, async () => {
    await withFetch(async () => Response.json({ isSuccess: true, data: { totalPages, items: [] } }), async () => {
      assert.equal((await handler.fetch()).status, 503);
    });
  });
}

for (const canonicalPath of [undefined, 'https://other.example/coffee-shops/shop', '/login', '/coffee-shops/../login', '/coffee-shops/shop?private=true', '/coffee-shops/..']) {
  test(`invalid public address (${canonicalPath}) is not included`, async () => {
    await withFetch(async () => Response.json({ isSuccess: true, data: { totalPages: 1, items: [item(canonicalPath)] } }), async () => {
      assert.equal((await handler.fetch()).status, 503);
    });
  });
}

test('empty public catalogs still produce the 10 public informational and discovery URLs', async () => {
  await withFetch(async input => {
    const pathname = new URL(input).pathname;
    if (pathname === '/api/roasters' || pathname === '/api/Catalogs/cities') {
      return Response.json({ isSuccess: true, data: [] });
    }
    return Response.json({ isSuccess: true, data: { totalPages: 0, items: [] } });
  }, async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 200);
    assert.equal((await response.text()).match(/<loc>/g)?.length, 10);
  });
});
