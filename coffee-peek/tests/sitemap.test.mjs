import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/sitemap.mjs';

const item = canonicalPath => ({ address: { canonicalPath } });
const publicFetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, 'https://api.coffeepeek.by');
  assert.equal(init.headers.Authorization, undefined);
  if (url.pathname === '/api/v1/feed') return Response.json({ isSuccess: true, data: { items: [], nextCursor: null } });
  if (url.pathname === '/api/v1/coffee-shops/search' || url.pathname === '/api/v1/coffees/search') {
    assert.equal(init.method, 'POST');
    const body = JSON.parse(init.body);
    assert.deepEqual(body, { ...(url.pathname.includes('coffee-shops') ? {} : { q: '', sort: 'name_asc' }), filters: {}, page: body.page, pageSize: 100 });
    const path = url.pathname.includes('coffee-shops') ? `/coffee-shops/shop-${body.page}` : `/coffees/coffee-${body.page}`;
    return Response.json({ isSuccess: true, data: { totalPages: 2, items: [item(path)] } });
  }
  assert.equal(url.pathname, '/api/Roasters');
  return Response.json({ isSuccess: true, data: [item('/roasters/roast&coffee'), item('/roasters/roast&coffee'), item(null)] });
};

async function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try { await run(); } finally { globalThis.fetch = original; }
}

test('sitemap includes every catalog page, unique canonical URLs and escaped XML', async () => {
  const calls = [];
  await withFetch(async (...args) => { calls.push(args); return publicFetch(...args); }, async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.match(response.headers.get('Cache-Control'), /s-maxage=300/);
    const xml = await response.text();
    assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
    for (const path of ['/', '/shops', '/cities/minsk', '/cities/minsk/specialty', '/cities/minsk/laptop-friendly', '/coffees', '/roasters', '/coffee-shops/shop-1', '/coffee-shops/shop-2', '/coffees/coffee-1', '/coffees/coffee-2']) {
      assert.ok(xml.includes(`<loc>https://coffeepeek.by${path}</loc>`), path);
    }
    assert.equal(xml.match(/roast&amp;coffee/g)?.length, 1);
    assert.doesNotMatch(xml, /\/login|\/settings|\/api\/|\/users\/|\/map<|\/feed<|\/privacy<|\/terms<|undefined|null/);
    assert.equal(calls.length, 6);
  });
});

test('an API failure returns an uncached 503 instead of a partial sitemap', async () => {
  await withFetch(async (input, init) => String(input).includes('/coffees/search') ? new Response(null, { status: 503 }) : publicFetch(input, init), async () => {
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

test('empty public catalogs still produce the public section URLs', async () => {
  await withFetch(async input => Response.json({ isSuccess: true, data: String(input).endsWith('/api/Roasters') ? [] : { totalPages: 0, items: [], nextCursor: null } }), async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 200);
    assert.equal((await response.text()).match(/<loc>/g)?.length, 8);
  });
});

test('public posts and authors are included across feed cursors, without private or unapproved posts', async () => {
  const first = '11111111-1111-1111-1111-111111111111';
  const second = '22222222-2222-2222-2222-222222222222';
  const post = (id, visibility = 'Public', moderationState = 'Approved') => ({
    checkIn: { id, visibility, moderationState, author: { canonicalPath: '/users/maria' } },
  });
  const feedCalls = [];
  await withFetch(async (input, init) => {
    const url = new URL(input);
    if (url.pathname !== '/api/v1/feed') return publicFetch(input, init);
    feedCalls.push(url.searchParams.get('cursor'));
    return Response.json({ isSuccess: true, data: url.searchParams.has('cursor')
      ? { items: [post(second), post(first)], nextCursor: null }
      : { items: [post(first), post('private', 'Private'), post('pending', 'Public', 'Pending')], nextCursor: 'next&cursor' } });
  }, async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 200);
    const xml = await response.text();
    assert.ok(xml.includes(`/check-ins/${first}</loc>`));
    assert.ok(xml.includes(`/check-ins/${second}</loc>`));
    assert.equal(xml.match(/\/users\/maria</g)?.length, 1);
    assert.doesNotMatch(xml, /\/check-ins\/private|\/check-ins\/pending/);
    assert.deepEqual(feedCalls, [null, 'next&cursor']);
  });
});

test('unavailable or looping public feeds do not publish partial sitemaps', async () => {
  for (const feed of [null, { items: [], nextCursor: 'same' }]) {
    await withFetch(async (input, init) => new URL(input).pathname === '/api/v1/feed'
      ? Response.json({ isSuccess: !!feed, data: feed }) : publicFetch(input, init), async () => {
      const response = await handler.fetch();
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
    });
  }
});

test('reviewed duplicate coffees appear once under the primary canonical URL', async () => {
  const aliases = (await import('../src/seo/canonicalAliases.json', { with: { type: 'json' } })).default;
  const [[from, to]] = Object.entries(aliases);
  await withFetch(async (input, init) => new URL(input).pathname === '/api/v1/coffees/search'
    ? Response.json({ isSuccess: true, data: { totalPages: 1, items: [item(from), item(to)] } }) : publicFetch(input, init), async () => {
    const response = await handler.fetch();
    assert.equal(response.status, 200);
    const xml = await response.text();
    assert.ok(!xml.includes(from));
    assert.equal(xml.split(`<loc>https://coffeepeek.by${to}</loc>`).length - 1, 1);
  });
});
