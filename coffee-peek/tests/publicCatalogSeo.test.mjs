import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/public-page.mjs';
import routes from '../vercel.json' with { type: 'json' };

const shell = '<html><head><title>coffeepeek.</title></head><body><div id="root"></div></body></html>';
const request = query => handler.fetch(new Request('https://coffeepeek.by/api/public-page?' + query));

test('catalog page URLs map to distinct requests without reusing the routing query parameter', () => {
  const match = source => routes.rewrites.find(rule => rule.source === source)?.destination;
  assert.equal(match('/shops'), '/api/public-page?view=shops');
  assert.equal(match('/shops/page/:number(\\d+)'), '/api/public-page?view=shops&catalogPage=:number');
  assert.match(match('/cities/:catalogCity/page/:number(\\d+)'), /view=city&catalogCity=:catalogCity&catalogPage=:number$/);
  for (const page of ['privacy', 'terms', 'download']) {
    assert.ok(routes.redirects.some(rule => rule.source === '/' + page + '.html' && rule.destination === '/' + page && rule.permanent));
  }
});

test('server HTML exposes real next/previous links, distinct cards, canonical, statuses, and city filters', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const { pathname } = new URL(input);
    if (pathname === '/spa-shell.html') return new Response(shell);
    assert.equal(pathname, '/api/v1/coffee-shops/search');
    const body = JSON.parse(init.body);
    calls.push(body);
    const key = (body.filters.city || 'all') + (body.filters.type ? '-' + body.filters.type : '') + '-' + body.page;
    const items = body.page <= 2 && body.filters.city !== 'brest'
      ? [{ address: { canonicalPath: '/coffee-shops/' + key }, name: 'Cafe ' + key, addressLine: 'Address' }]
      : [];
    return Response.json({ isSuccess: true, data: { items, totalPages: 2, totalItems: 25, currentPage: body.page, pageSize: 24 } });
  });

  const first = await request('view=shops');
  assert.equal(first.status, 200);
  const a = await first.text();
  assert.match(a, /href="\/shops\/page\/2"/);
  assert.match(a, /href="\/coffee-shops\/all-1"/);

  const second = await request('view=shops&catalogPage=2&utm_source=test');
  assert.equal(second.status, 200);
  assert.equal(second.headers.get('X-Robots-Tag'), null);
  const b = await second.text();
  assert.match(b, /<link rel="canonical" href="https:\/\/coffeepeek.by\/shops\/page\/2">/);
  assert.match(b, /страница 2 \| coffeepeek/);
  assert.match(b, /href="\/shops">Назад/);
  assert.doesNotMatch(b, /coffee-shops\/all-1|>Далее</);
  assert.match(b, /href="\/coffee-shops\/all-2"/);
  assert.match(b, /"kind":"shops-list","key":"\/shops\/page\/2"/);

  const wrongPage = await request('view=shops&catalogPage=3');
  assert.equal(wrongPage.status, 404);
  assert.equal(wrongPage.headers.get('X-Robots-Tag'), 'noindex');

  const invalidPage = await request('view=shops&catalogPage=02');
  assert.equal(invalidPage.status, 404);
  const legacy = await request('view=shops&page=2&utm_source=test');
  assert.equal(legacy.status, 308);
  assert.equal(legacy.headers.get('Location'), '/shops/page/2?utm_source=test');

  const specialty = await request('view=city&catalogCity=minsk&catalogTopic=specialty');
  assert.equal(specialty.status, 200);
  const city = await specialty.text();
  assert.match(city, /Спешелти-кофейни Минска/);
  assert.match(city, /href="\/coffee-shops\/minsk-specialty-1"/);
  assert.match(city, /href="\/cities\/minsk\/specialty\/page\/2"/);
  assert.deepEqual(calls.map(x => [x.filters, x.page, x.pageSize]), [
    [{}, 1, 24], [{}, 2, 24], [{}, 3, 24], [{ city: 'minsk', type: 'specialty' }, 1, 24],
  ]);

  const filtered = await request('view=shops&catalogPage=2&priceRange=cheap');
  assert.equal(filtered.headers.get('X-Robots-Tag'), 'noindex, follow');
  assert.doesNotMatch(await filtered.text(), /"@type":"CollectionPage"/);
  const empty = await request('view=city&catalogCity=brest');
  assert.equal(empty.status, 404);
  assert.equal((await request('view=city&catalogCity=unknown')).status, 404);
});

test('metro and Grodno topic pages request their own shops and link to sibling topics', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    if (new URL(input).pathname === '/spa-shell.html') return new Response(shell);
    calls.push(JSON.parse(init.body));
    return Response.json({ isSuccess: true, data: { items: [{ address: { canonicalPath: '/coffee-shops/near' }, name: 'Near' }], totalPages: 1, totalItems: 5 } });
  });
  const rule = routes.rewrites.find(entry => entry.source === '/cities/minsk/metro/:station');
  const metro = await request(rule.destination.split('?')[1].replace(':station', 'nemiga'));
  assert.equal(metro.status, 200);
  const html = await metro.text();
  assert.match(html, /<link rel="canonical" href="https:\/\/coffeepeek.by\/cities\/minsk\/metro\/nemiga">/);
  assert.match(html, /Кофейни у метро «Немига»/);
  assert.match(html, /href="\/cities\/minsk\/metro\/vostok"/);
  assert.match(html, /"kind":"shops-list","key":"\/cities\/minsk\/metro\/nemiga"/);
  assert.equal(calls[0].sort, 'distance_asc');
  assert.equal(calls[0].filters.radiusKm, 0.7);
  assert.equal(calls[0].filters.city, 'minsk');

  const grodno = await request('view=city&catalogCity=grodno&catalogTopic=pet-friendly');
  assert.equal(grodno.status, 200);
  assert.match(await grodno.text(), /Кофейни Гродно, куда можно с собакой/);
  assert.deepEqual(calls[1].filters, { city: 'grodno', tags: ['pet-friendly'] });
  assert.equal(calls[1].sort, 'recommended');

  for (const missing of ['catalogCity=brest&catalogTopic=pet-friendly', 'catalogCity=minsk&catalogTopic=metro/unknown', 'catalogCity=grodno&catalogTopic=metro/nemiga']) {
    assert.equal((await request('view=city&' + missing)).status, 404, missing);
  }
  assert.equal(calls.length, 2);
});

test('temporary API errors return retryable 503, not a 200 or a false 404', async t => {
  t.mock.method(globalThis, 'fetch', async input => new URL(input).pathname === '/spa-shell.html'
    ? new Response(shell)
    : new Response(null, { status: 503, headers: { 'Retry-After': '45' } }));
  const r = await request('view=shops&catalogPage=2');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('Retry-After'), '45');
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
});
