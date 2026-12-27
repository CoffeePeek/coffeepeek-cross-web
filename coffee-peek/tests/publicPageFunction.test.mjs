import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import handler, { HOME_TITLE, renderBusinessPage, renderHomePage, renderPublicPage, renderStaticSeoPage } from '../api/public-page.mjs';
import business from '../src/content/business.json' with { type: 'json' };
import canonicalAliases from '../src/seo/canonicalAliases.json' with { type: 'json' };
import vercelConfig from '../vercel.json' with { type: 'json' };

const shell = '<html><head><title>coffeepeek.</title></head><body><div id="root"></div></body></html>';
const address = { slug: '1801', canonicalPath: '/coffee-shops/1801', revision: 1, isAlias: false };
const shop = {
  address, name: '1801 кофе', description: 'Спешелти кофейня', rating: 4.9, checkInCount: 20,
  location: { address: 'пр. Независимости 95', latitude: 53.9, longitude: 27.6 },
  photos: [{ fullUrl: 'https://media.example/shop.jpg' }],
  menu: { currency: 'BYN', items: [{ nameRu: 'Капучино', availability: 'Present', price: 7 }] },
};

async function withMock(body, run, status = 200) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/spa-shell.html')) return new Response(shell);
    calls.push({ url, init });
    assert.doesNotMatch(url, /public-address/);
    return typeof body === 'function'
      ? body(new URL(url), init)
      : new Response(JSON.stringify(body), { status, headers: { 'Retry-After': '30' } });
  };
  try { await run(calls); } finally { globalThis.fetch = original; }
}

test('home ships a full-width link preview using the checked-in JPEG', () => {
  const html = renderHomePage(shell);
  assert.match(html, /property="og:image" content="https:\/\/coffeepeek\.by\/images\/social\/coffeepeek-share-v1\.jpg"/);
  assert.match(html, /property="og:image:type" content="image\/jpeg"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:image" content="https:\/\/coffeepeek\.by\/images\/social\/coffeepeek-share-v1\.jpg"/);
  const asset = readFileSync(new URL('../public/images/social/coffeepeek-share-v1.jpg', import.meta.url));
  assert.equal(asset.readUInt16BE(0), 0xffd8);
});

test('home is an indexable informational landing with discovery links, geo-focused title, and FAQPage schema', () => {
  const html = renderHomePage(shell);
  assert.ok(html.includes(`<title>${HOME_TITLE}</title>`));
  assert.match(html, /Минска и Беларуси/);
  assert.match(html, /name="robots" content="index, follow"/);
  assert.match(html, /"@type":"WebSite"/);
  assert.match(html, /"@type":"FAQPage"/);
  assert.match(html, /Что такое coffeepeek\?/);
  for (const path of ['/shops', '/cities/minsk', '/cities/minsk/specialty', '/search', '/picks', '/map', '/roasters', '/business', '/download', '/support', '/privacy', '/terms']) {
    assert.ok(html.includes(`href="${path}"`), path);
  }
  assert.doesNotMatch(html, /href="\/(?:feed|coffees|collections)(?:[/?"])/);
});

test('static SEO prerender pages ship readable server-rendered body content and clean metadata', () => {
  const html = renderStaticSeoPage(
    shell.replace('</head>', '<meta name="robots" content="noindex, follow"></head>'),
    {
      title: 'coffeepeek. | Политика конфиденциальности',
      description: 'Описание политики.',
      path: '/privacy',
      heading: 'Политика конфиденциальности coffeepeek',
      intro: 'Краткое введение.',
      body: '<p>Текст раздела</p>',
    },
  );
  assert.match(html, /name="robots" content="index, follow"/);
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /rel="canonical" href="https:\/\/coffeepeek\.by\/privacy"/);
  assert.match(html, /id="server-rendered-content"/);
  assert.match(html, /<h1[^>]*>Политика конфиденциальности coffeepeek<\/h1>/);
  assert.match(html, /Текст раздела/);
});

test('newsletter utility has an explicit private SPA rewrite while privacy remains public', () => {
  const page = '/profile/newsletter';
  const position = vercelConfig.rewrites.findIndex(rule => rule.source === page);
  const fallback = vercelConfig.rewrites.findIndex(rule => rule.source === '/:path*');
  assert.ok(position >= 0 && position < fallback);
  assert.equal(vercelConfig.rewrites[position].destination, '/spa-shell.html');
  assert.equal(vercelConfig.headers.find(rule => rule.source === page)?.headers.find(header => header.key === 'X-Robots-Tag')?.value, 'noindex');
  assert.equal(vercelConfig.headers.find(rule => rule.source === page)?.headers.find(header => header.key === 'Cache-Control')?.value, 'no-store');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/privacy')?.destination, '/privacy.html');
});

test('business ships meaningful indexable HTML, FAQPage schema, access instructions and support contact without JavaScript', () => {
  const html = renderBusinessPage(shell.replace('</head>', '<meta name="robots" content="noindex, follow"><link rel="canonical" href="https://coffeepeek.by/"></head>'));
  assert.ok(html.includes(`<title>coffeepeek. | ${business.title}</title>`));
  assert.ok(html.includes(`<meta name="description" content="${business.description}">`));
  assert.match(html, /name="robots" content="index, follow"/);
  assert.match(html, /"@type":"FAQPage"/);
  assert.doesNotMatch(html, /noindex/);
  assert.equal(html.match(/rel="canonical"/g)?.length, 1);
  assert.match(html, /rel="canonical" href="https:\/\/coffeepeek\.by\/business"/);
  for (const text of ['Кофейням', 'Обжарщикам', 'Подтвердите связь', 'После проверки', 'info@coffeepeek.by']) assert.ok(html.includes(text));
  assert.match(html, /href="mailto:info@coffeepeek.by\?subject=/);
  assert.match(html, /href="\/support"/);
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/business')?.destination, '/business.html');
  assert.equal(vercelConfig.redirects.find(rule => rule.source === '/business.html')?.destination, '/business');
});

test('business public-page handler returns HTTP 200 without business API requests or a noindex header', async () => {
  await withMock(() => { throw new Error('Business page must not need business API data'); }, async calls => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=business'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Robots-Tag'), null);
    assert.match(await response.text(), /Ваш бизнес\. Ваша страница\./);
    assert.equal(calls.length, 0);
  });
});

test('still-retired discovery and editing entrypoints return HTTP 410 Gone with noindex, while picks/search/roasters/map are active rewrites', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Removed web pages must not fetch'); };
  try {
    for (const query of ['view=removed-web-page', 'view=coffee-catalog-redirect', 'view=catalog&kind=coffees',
      'page=minsk', 'page=minsk-topic&topic=specialty', 'page=city-redirect&slug=minsk', 'page=collection&id=123', 'page=address&kind=coffees&segment=bean']) {
      const response = await handler.fetch(new Request(`https://coffeepeek.by/api/public-page?${query}&q=old&page=2`));
      assert.equal(response.status, 410, query);
      assert.equal(response.headers.get('Location'), null);
      assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
      const html = await response.text();
      assert.match(html, /name="robots" content="noindex, follow"/);
      assert.match(html, /href="\/search"/);
      assert.match(html, /href="\/picks"/);
    }
  } finally { globalThis.fetch = original; }
  for (const source of ['/coffees', '/profile', '/settings', '/collections/:id', '/coffee-zones/:slug']) {
    assert.equal(vercelConfig.rewrites.find(rule => rule.source === source)?.destination, '/api/public-page?view=removed-web-page', source);
  }
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/picks')?.destination, '/api/public-page?page=picks');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/picks/:slug')?.destination, '/api/public-page?page=pick&slug=:slug&path=/picks/:slug');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/search')?.destination, '/api/public-page?view=search');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/shops')?.destination, '/api/public-page?view=shops');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/roasters')?.destination, '/api/public-page?page=roasters');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/roasters/:roasterId')?.destination, '/api/public-page?page=address&kind=roasters&segment=:roasterId&path=/roasters/:roasterId');
  assert.equal(vercelConfig.rewrites.find(rule => rule.source === '/map')?.destination, '/api/public-page?page=map');
});

test('picks list SSR merges global and city editorial collections, preserves sortOrder, and includes JSON-LD + hydration', async () => {
  await withMock(url => {
    if (url.pathname === '/api/Catalogs/cities') {
      return Response.json({ isSuccess: true, data: [{ address: { slug: 'minsk' }, name: 'Минск' }] });
    }
    if (url.pathname === '/api/v1/editorial-collections') {
      if (url.searchParams.get('citySlug') === 'minsk') {
        return Response.json({
          isSuccess: true,
          data: {
            items: [
              { id: 'c1', slug: 'minsk-first', canonicalPath: '/picks/minsk-first', title: 'Первый кофе в Минске', description: 'Маршрут по городу', cityName: 'Минск', sortOrder: 1, visibleShopCount: 8, cover: { url: '/api/v1/editorial-collections/minsk-first/cover/1' } },
              { id: 'g1', slug: 'mova', canonicalPath: '/picks/mova', title: 'Мова і кава', description: 'Кофейни с белорусским языком', cityName: null, sortOrder: 2, visibleShopCount: 2, cover: null },
            ],
          },
        });
      }
      return Response.json({
        isSuccess: true,
        data: { items: [{ id: 'g1', slug: 'mova', canonicalPath: '/picks/mova', title: 'Мова і кава', description: 'Кофейни с белорусским языком', cityName: null, sortOrder: 2, visibleShopCount: 2, cover: null }] },
      });
    }
    throw new Error(`Unexpected URL: ${url.href}`);
  }, async () => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=picks'));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<title>Подборки кофеен Минска и Беларуси — coffeepeek\.<\/title>/);
    assert.match(html, /href="\/picks\/minsk-first"/);
    assert.match(html, /href="\/picks\/mova"/);
    assert.ok(html.indexOf('Первый кофе в Минске') < html.indexOf('Мова і кава'));
    assert.match(html, /"@type":"CollectionPage"/);
    assert.match(html, /"@type":"BreadcrumbList"/);
    const ssr = JSON.parse(html.match(/id="coffeepeek-ssr-data" type="application\/json">(.*?)<\/script>/)[1]);
    assert.equal(ssr.kind, 'picks');
    assert.equal(ssr.data.items.length, 2);
  });
});

test('editorial pick detail SSR resolves API-relative cover image, curator note, and 301 canonicalizes slug', async () => {
  const detail = {
    id: 'g1', slug: 'mova', canonicalPath: '/picks/mova', title: 'Мова і кава',
    description: 'Кофейни, где говорят по-белорусски.', cityName: null, visibleShopCount: 1,
    cover: { photoId: 'p1', url: '/api/v1/editorial-collections/mova/cover/p1?variant=card' },
    items: [{
      shopId: 's1', address: { slug: 'mroya', canonicalPath: '/coffee-shops/mroya', revision: 1, isAlias: false },
      name: 'Мроя', cityName: 'Минск', streetAddress: 'просп. Независимости, 43', rating: 5, checkInCount: 5,
      note: 'Душевный фильтр и разговор по-белорусски.',
    }],
  };
  await withMock({ isSuccess: true, data: detail }, async () => {
    const redirect = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=pick&slug=mova&path=/picks/old-alias'));
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('Location'), '/picks/mova');

    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=pick&slug=mova&path=/picks/mova'));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<title>Мова і кава — подборка кофеен \| coffeepeek\.<\/title>/);
    assert.match(html, /property="og:image" content="https:\/\/api\.coffeepeek\.by\/api\/v1\/editorial-collections\/mova\/cover\/p1\?variant=card"/);
    assert.match(html, /href="\/coffee-shops\/mroya"/);
    assert.match(html, /Душевный фильтр и разговор по-белорусски\./);
    assert.match(html, /"@type":"CollectionPage"/);
  });
});

test('editorial pick SSR renders every ordered shop link and hydrates the complete collection', async () => {
  const items = Array.from({ length: 26 }, (_, index) => {
    const slug = `branch-${index + 1}`;
    return { shopId: slug, address: { slug, canonicalPath: `/coffee-shops/${slug}` }, name: 'Одна сеть' };
  });
  await withMock(url => {
    const limit = Number(url.searchParams.get('limit') ?? 20);
    assert.equal(url.pathname, '/api/v1/editorial-collections/many');
    assert.equal(limit, 50);
    return Response.json({ isSuccess: true, data: {
      slug: 'many', canonicalPath: '/picks/many', title: 'Подборка',
      visibleShopCount: items.length, items: items.slice(0, limit), nextCursor: limit < items.length ? 'more' : null,
    } });
  }, async calls => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=pick&slug=many'));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.deepEqual([...html.matchAll(/href="(\/coffee-shops\/branch-\d+)"/g)].map(match => match[1]),
      items.map(item => item.address.canonicalPath));
    const ssr = JSON.parse(html.match(/<script[^>]+id="coffeepeek-ssr-data"[^>]*>(.*?)<\/script>/s)[1]);
    assert.deepEqual(ssr.data.items, items);
    assert.equal(calls.length, 1);
  });
});

test('search is noindex, and roasters, roaster detail and map preserve their SSR metadata and CSP', async () => {
  await withMock(url => {
    if (url.pathname === '/api/v1/coffee-shops/search') return Response.json({ isSuccess: true, data: { items: [shop], totalPages: 1, totalItems: 1 } });
    if (url.pathname === '/api/roasters') return Response.json({ isSuccess: true, data: [{ address: { slug: 'roast', canonicalPath: '/roasters/roast' }, name: 'Roast' }] });
    if (url.pathname === '/api/Roasters/by-slug/roast') {
      return Response.json({
        isSuccess: true,
        data: {
          address: { slug: 'roast', canonicalPath: '/roasters/roast', revision: 1, isAlias: false },
          name: 'Roast', about: 'Спешелти обжарка', photos: [],
          coffeeShelf: {
            items: [{ id: '1', slug: 'guji', name: 'Гуджи' }],
            previewItems: [{ id: '2', slug: 'next-bag', name: 'Дальше' }],
            shelfVersion: 'first-version', totalAvailableCount: 2, hasMore: true,
          },
          tags: [{ slug: 'filter', name: 'Под фильтр' }],
          shops: [{ id: '1801', address: { slug: '1801', canonicalPath: '/coffee-shops/1801' }, name: '1801 кофе' }],
        },
      });
    }
    throw new Error(`Unexpected URL: ${url.href}`);
  }, async () => {
    const searchRes = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=search'));
    assert.equal(searchRes.status, 200);
    const csp = searchRes.headers.get('Content-Security-Policy') || '';
    assert.match(csp, /https:\/\/tiles\.openfreemap\.org/);
    assert.match(csp, /worker-src 'self' blob:/);
    const searchHtml = await searchRes.text();
    assert.match(searchHtml, /href="\/coffee-shops\/1801"/);
    assert.match(searchHtml, /name="robots" content="noindex, follow"/);
    assert.equal(searchRes.headers.get('X-Robots-Tag'), 'noindex, follow');
    assert.doesNotMatch(searchHtml, /"@type":"CollectionPage"/);

    const filteredSearch = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=search&q=filter'));
    assert.equal(filteredSearch.headers.get('X-Robots-Tag'), 'noindex, follow');
    assert.match(await filteredSearch.text(), /name="robots" content="noindex, follow"/);

    const roastersRes = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=roasters'));
    assert.equal(roastersRes.status, 200);
    assert.match(await roastersRes.text(), /href="\/roasters\/roast"/);

    const roasterDetailRes = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=address&kind=roasters&segment=roast&path=/roasters/roast'));
    assert.equal(roasterDetailRes.status, 200);
    assert.equal(roasterDetailRes.headers.get('Cache-Control'), 'no-store');
    const roasterHtml = await roasterDetailRes.text();
    assert.match(roasterHtml, /href="\/coffees\/guji">Гуджи/);
    assert.doesNotMatch(roasterHtml, /href="\/coffees\/next-bag"/);
    assert.match(roasterHtml, /<title>Roast — обжарщик кофе, кофейни и контакты \| coffeepeek\.<\/title>/);
    assert.match(roasterHtml, /href="\/coffee-shops\/1801"/);
    assert.match(roasterHtml, /"@type":"Organization"/);

    const mapRes = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=map'));
    assert.equal(mapRes.status, 200);
    assert.match(await mapRes.text(), /Карта кофеен Минска и Беларуси — coffeepeek/);
  });
});

test('shop details are directly in data; menu, photos and structured metadata render with roaster links', async () => {
  const detail = {
    ...shop, description: '', city: { slug: 'minsk' }, type: 'Specialty', priceRange: 'Moderate',
    shopContact: { phone: '+375 29 111-22-33', website: 'https://1801.example', instagram: '@1801coffee' },
    tags: [{ slug: 'laptop-friendly', name: 'С ноутбуком' }],
    userCheckIns: [{ id: 'private-id', text: 'Личная заметка', visibility: 'Private' }],
    roasters: [{ name: 'Roast', address: { canonicalPath: '/roasters/roast' } }],
    menu: { ...shop.menu, items: [...shop.menu.items, { nameRu: 'Неподтверждённый напиток', availability: 'Unknown' }] },
    schedules: [
      { dayOfWeek: 'Monday', intervals: [{ openTime: '05:00:00', closeTime: '20:00:00' }] },
      { dayOfWeek: 'Tuesday', isClosed: true, intervals: [] },
    ],
  };
  await withMock({ isSuccess: true, data: detail }, async calls => {
    const result = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    assert.equal(result.status, 200);
    assert.match(result.html, /Капучино — 7 BYN/);
    assert.doesNotMatch(result.html, /Неподтверждённый напиток/);
    assert.doesNotMatch(result.html, /Личная заметка/);
    assert.match(result.html, /href="\/roasters\/roast"/);
    assert.match(result.html, /property="og:image"/);
    assert.match(result.html, /CafeOrCoffeeShop/);
    assert.match(result.html, /<title>1801 кофе — Минск, пр\. Независимости 95 — меню и цены, отзывы \| coffeepeek\.<\/title>/);
    assert.match(result.html, /meta name="description" content="[^"]*Оценка посетителей: 4,9 из 5/);
    assert.match(result.html, /<h2>Часы работы<\/h2>/);
    assert.match(result.html, /<time datetime="08:00">08:00<\/time>–<time datetime="23:00">23:00<\/time>/);
    assert.doesNotMatch(result.html, /href="\/cities\//);
    const ldScripts = [...result.html.matchAll(/type="application\/ld\+json">(.*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    assert.equal(ldScripts.length, 2);
    const [schema, breadcrumb] = ldScripts;
    assert.equal(schema.address.addressLocality, 'Минск');
    assert.equal(schema.address.addressCountry, 'BY');
    assert.equal(schema.priceRange, '8 BYN');
    assert.equal(schema.telephone, '+375 29 111-22-33');
    assert.deepEqual(schema.sameAs, ['https://1801.example/', 'https://www.instagram.com/1801coffee/']);
    assert.equal(schema.hasMenu.hasMenuItem[0].name, 'Капучино');
    assert.equal(schema.hasMenu.hasMenuItem[0].offers.price, 7);
    assert.equal(schema.aggregateRating, undefined);
    assert.deepEqual(schema.openingHoursSpecification, [
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Monday', opens: '08:00', closes: '23:00' },
    ]);
    assert.equal(breadcrumb['@type'], 'BreadcrumbList');
    const ssrPayload = JSON.parse(result.html.match(/id="coffeepeek-ssr-data" type="application\/json">(.*?)<\/script>/)[1]);
    assert.equal(ssrPayload.kind, 'shops');
    assert.equal(ssrPayload.segment, '1801');
    assert.equal(ssrPayload.data.userCheckIns, undefined);
    assert.equal(calls.length, 1);
  });
});

test('shop AggregateRating JSON-LD is emitted when upstream supplies ratingCount', async () => {
  await withMock({ isSuccess: true, data: { ...shop, ratingCount: 14 } }, async () => {
    const { html } = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    const schema = JSON.parse(html.match(/type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.deepEqual(schema.aggregateRating, {
      '@type': 'AggregateRating',
      ratingValue: 4.9,
      ratingCount: 14,
      bestRating: 5,
      worstRating: 1,
    });
  });
});

test('an empty shop description still shares its address and rating', async () => {
  await withMock({ isSuccess: true, data: { ...shop, description: '  ' } }, async () => {
    const { html } = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    assert.match(html, /property="og:description" content="Кофейня «1801 кофе». Адрес: пр. Независимости 95. Оценка посетителей: 4,9 из 5./);
    assert.match(html, /name="twitter:description" content="Кофейня «1801 кофе»/);
  });
});
test('sharing uses the primary photo card variant even if other photos precede it', async () => {
  const photos = [
    { fullUrl: 'https://media.example/other.jpg', sortIndex: 0 },
    { isPrimary: true, fullUrl: 'https://media.example/original.jpg', urls: { card: 'https://media.example/card.jpg', detail: 'https://media.example/detail.jpg' } },
  ];
  await withMock({ isSuccess: true, data: { ...shop, photos } }, async () => {
    const { html } = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    assert.match(html, /property="og:image" content="https:\/\/media.example\/card.jpg"/);
    assert.match(html, /name="twitter:image" content="https:\/\/media.example\/card.jpg"/);
    assert.match(html, /"image":"https:\/\/media.example\/card.jpg"/);
  });
});
test('a photo without a usable URL does not hide a later valid photo', async () => {
  await withMock({ isSuccess: true, data: { ...shop, photos: [{ fullUrl: null }, ...shop.photos] } }, async () => {
    const { html } = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    assert.match(html, /property="og:image" content="https:\/\/media.example\/shop.jpg"/);
  });
});
test('shops without photos get an absolute public fallback image and no invented rating', async () => {
  await withMock({ isSuccess: true, data: { ...shop, description: '', photos: [], rating: 0, checkInCount: 0 } }, async () => {
    const { html } = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    assert.match(html, /property="og:image" content="https:\/\/coffeepeek\.by\/images\/social\/coffeepeek-share-v1\.jpg"/);
    assert.match(html, /property="og:image:width" content="1200"/);
    assert.doesNotMatch(html, /Оценка посетителей|AggregateRating/);
  });
});
test('shell defaults are replaced rather than competing with shop metadata', async () => {
  const original = globalThis.fetch;
  const defaults = shell.replace('</head>', '<meta name="description" content="Default"><meta property="og:image" content="https://example.com/default.png"><meta name="twitter:card" content="summary"><link rel="canonical" href="https://example.com/"><script type="application/ld+json">{"old":true}</script></head>');
  globalThis.fetch = async input => String(input).endsWith('/spa-shell.html')
    ? new Response(defaults) : Response.json({ isSuccess: true, data: shop });
  try {
    const { html } = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    for (const tag of ['name="description"', 'property="og:image"', 'name="twitter:card"', 'rel="canonical"']) {
      assert.equal(html.split(tag).length - 1, 1, tag);
    }
    assert.doesNotMatch(html, /example.com\/default|content="Default"|"old":true/);
  } finally { globalThis.fetch = original; }
});
for (const kind of ['shops', 'users', 'roasters']) {
  test(`${kind}: public canonical aliases redirect to the allowed detail page`, async () => {
    const section = kind === 'users' ? 'users' : kind === 'roasters' ? 'roasters' : 'coffee-shops';
    const metadata = { slug: 'public', canonicalPath: `/${section}/public`, isAlias: true };
    const body = kind === 'users' ? { data: { userName: 'Author' }, address: metadata }
      : { isSuccess: true, data: { ...shop, address: metadata } };
    await withMock(body, async calls => {
      const response = await handler.fetch(new Request(`https://coffeepeek.by/api/public-page?page=address&kind=${kind}&segment=old&path=/old`));
      assert.equal(response.status, 301);
      assert.equal(response.headers.get('Location'), metadata.canonicalPath);
      assert.equal(calls.length, 1);
    });
  });
}
for (const status of [400, 404, 429, 503]) {
  test(`HTTP ${status} is preserved without fallback`, async () => {
    await withMock(null, async calls => {
      const result = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=address&kind=shops&segment=petr&path=/coffee-shops/petr'));
      assert.equal(result.status, status);
      assert.equal(result.retryAfter, '30');
      assert.equal(calls.length, 1);
      assert.match(calls[0].url, /by-slug\/petr$/);
    }, status);
  });
}
test('replacement patterns in names remain literal', async () => {
  await withMock({ isSuccess: true, data: { ...shop, name: "Кофе $` $' $&" } }, async () => {
    const result = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    assert.match(result.html, /Кофе \$` \$&#39; \$&amp;/);
    assert.equal(result.html.match(/<head>/g)?.length, 1);
    assert.equal(result.html.match(/<body>/g)?.length, 1);
  });
});

test('unknown routes return readable 404 HTML and noindex without querying the API', async () => {
  await withMock(null, async calls => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=not-found&path=/missing'));
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
    assert.match(await response.text(), /Страница не найдена/);
    assert.equal(calls.length, 0);
  });
});

test('public profile with content is indexable and reads only its own public posts, while empty or blocked profiles are noindex', async () => {
  const userAddress = { slug: 'maria', canonicalPath: '/users/maria' };
  await withMock(url => {
    if (url.pathname === '/api/Users/by-slug/maria') return Response.json({ data: {
      userName: 'Maria', about: 'Люблю кофе', avatarUrl: 'https://media.example/avatar.jpg', checkInCount: 2,
    }, address: userAddress });
    assert.equal(url.pathname, '/api/v1/feed');
    assert.equal(url.searchParams.get('authorSlug'), 'maria');
    return Response.json({ isSuccess: true, data: { items: [
      { checkIn: shopCheckIn },
      { checkIn: { ...shopCheckIn, text: 'Private text', visibility: 'Private' } },
      { checkIn: { ...shopCheckIn, text: 'Other author', author: { canonicalPath: '/users/other' } } },
    ], nextCursor: null } });
  }, async calls => {
    const result = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=address&kind=users&segment=maria&path=/users/maria'));
    assert.equal(result.status, 200);
    assert.match(result.html, /name="robots" content="index, follow"/);
    assert.match(result.html, /rel="canonical" href="https:\/\/coffeepeek\.by\/users\/maria"/);
    assert.match(result.html, /Люблю кофе/);
    assert.match(result.html, /src="https:\/\/media\.example\/avatar\.jpg"/);
    assert.match(result.html, /href="\/check-ins\//);
    assert.doesNotMatch(result.html, /Private text|Other author|href="\/(?:coffees|collections|feed|profile|settings)(?:[/?"])/);
    assert.equal(calls.length, 2);
  });

  await withMock(url => url.pathname === '/api/Users/by-slug/empty'
    ? Response.json({ data: { userName: 'EmptyUser', about: '', checkInCount: 0 }, address: { slug: 'empty', canonicalPath: '/users/empty' } })
    : Response.json({ isSuccess: true, data: { items: [], nextCursor: null } }), async () => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=address&kind=users&segment=empty&path=/users/empty'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, follow');
    const html = await response.text();
    assert.match(html, /name="robots" content="noindex, follow"/);
    assert.match(html, /meta name="description" content="Публичный профиль EmptyUser в coffeepeek\."/);
  });
});

test('blocked public profiles never request posts or other profile data and carry noindex', async () => {
  await withMock({ data: { userName: 'Hidden', isBlockedByViewer: true }, address: { slug: 'hidden', canonicalPath: '/users/hidden' } }, async calls => {
    const result = await renderPublicPage(new Request('https://coffeepeek.by/api/public-page?page=address&kind=users&segment=hidden&path=/users/hidden'));
    assert.equal(result.status, 200);
    assert.equal(result.noindex, true);
    assert.match(result.html, /name="robots" content="noindex, follow"/);
    assert.equal(calls.length, 1);
  });
});

test('legacy shop URLs redirect to their canonical coffee-shop URLs', async () => {
  await withMock({ isSuccess: true, data: shop }, async () => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801&path=/shops/1801'));
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('Location'), '/coffee-shops/1801');
  });
});

test('a check-in QR scanned without the app asks to install it and scan again', async () => {
  await withMock({ isSuccess: true, data: shop }, async calls => {
    const scanned = 'https://coffeepeek.by/api/public-page?page=address&kind=shops&segment=1801&path=/coffee-shops/1801&checkin=1&qr=secret-code';
    const response = await handler.fetch(new Request(scanned));
    const html = await response.text();
    const content = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match(content, /1801 кофе/);
    assert.match(content, /Отметь кофе в приложении/);
    assert.match(content, /отсканируй QR ещё раз/);
    assert.match(content, /href="\/download\/auto"/);
    assert.match(content, /href="\/coffee-shops\/1801"/);
    assert.doesNotMatch(content, /штамп|скидк|подар|бесплатн|лояльност/i);
    assert.match(html, /rel="canonical" href="https:\/\/coffeepeek\.by\/coffee-shops\/1801"/);
    assert.doesNotMatch(html, /secret-code/);
    assert.equal(calls.length, 1);
    assert.doesNotMatch(calls[0].url, /secret-code/);
  });
});

test('a printed QR of a renamed café still leads to the check-in page', async () => {
  await withMock({ isSuccess: true, data: shop }, async () => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=address&kind=shops&segment=old&path=/coffee-shops/old&checkin=1&qr=secret-code'));
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), '/coffee-shops/1801?checkin=1');
  });
});

const checkInId = '6966d36f-f903-ccf8-8009-1a651d0c58ad';
const checkInPhoto = `/api/v1/check-ins/${checkInId}/photos/3bc9f4c4-ac3d-4fb8-ad2f-409c8ec3f548`;
const shopCheckIn = {
  kind: 'Shop', home: null, id: checkInId, username: 'Maria', shopName: 'Memories',
  shop: { slug: 'memories', canonicalPath: '/coffee-shops/memories' },
  author: { slug: 'maria', canonicalPath: '/users/maria' },
  text: 'Пробовала тут воронку.\nПока мой фаворит', rating: { coffee: 5, service: 4, place: 5 },
  drinkNameRu: 'V60 / воронка', visibility: 'Public', moderationState: 'Approved',
  photos: [{ sortIndex: 0, url: checkInPhoto, variants: [
    { purpose: 'feed', format: 'jpeg', width: 720, height: 960, url: `${checkInPhoto}/variants/v/1/feed.jpeg` },
    { purpose: 'detail', format: 'webp', width: 1200, height: 1600, url: `${checkInPhoto}/variants/v/1/detail.webp` },
    { purpose: 'detail', format: 'jpeg', width: 1200, height: 1600, url: `${checkInPhoto}/variants/v/1/detail.jpeg` },
  ] }],
};
const checkInRequest = (id = checkInId) => new Request(`https://coffeepeek.by/api/public-page?page=check-in&id=${id}`);

test('shop HTML exposes public check-ins and features without leaking private or rejected posts', async () => {
  await withMock({ isSuccess: true, data: { ...shop,
    brewMethods: [{ name: 'Hario V60' }], roasters: [{ name: 'Roast', address: { canonicalPath: '/roasters/roast' } }],
    checkIns: [shopCheckIn, { ...shopCheckIn, visibility: 'Private', text: 'Private text' }, { ...shopCheckIn, moderationState: 'Rejected', text: 'Rejected text' }],
  } }, async () => {
    const response = await handler.fetch(new Request('https://coffeepeek.by/api/public-page?page=shop&shopId=1801'));
    const html = await response.text();
    assert.match(html, /Hario V60/);
    assert.match(html, /Roast/);
    assert.match(html, /href="\/roasters\/roast"/);
    assert.doesNotMatch(html, /href="\/(?:coffees|collections|cities)\//);
    assert.ok(html.includes(`href="/check-ins/${checkInId}"`));
    assert.match(html, /Пробовала тут воронку/);
    assert.doesNotMatch(html, /Private text|Rejected text/);
  });
});

test('a non-public check-in returned by upstream is never served as a public post', async () => {
  await withMock({ isSuccess: true, data: { ...shopCheckIn, visibility: 'Private' } }, async () => {
    const response = await handler.fetch(checkInRequest());
    assert.equal(response.status, 404);
    const html = await response.text();
    assert.match(html, /name="robots" content="noindex, follow"/);
    assert.doesNotMatch(html, /Пробовала тут воронку/);
  });
});

test('shop check-in keeps OpenGraph previews and followable shop links while marked noindex, follow', async () => {
  await withMock({ isSuccess: true, data: shopCheckIn }, async calls => {
    const response = await handler.fetch(checkInRequest());
    const html = await response.text();
    const head = html.split('</head>')[0];
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, follow');
    assert.deepEqual(calls.map(call => call.url), [`https://api.coffeepeek.by/api/v1/check-ins/${checkInId}`]);
    assert.match(head, /name="robots" content="noindex, follow"/);
    assert.match(head, /<title>Maria — чекин в кофейне «Memories» — coffeepeek\.<\/title>/);
    assert.match(head, /property="og:description" content="Пробовала тут воронку. Пока мой фаворит"/);
    assert.match(head, /property="og:type" content="article"/);
    assert.match(head, new RegExp(`<link rel="canonical" href="https://coffeepeek.by/check-ins/${checkInId}">`));
    assert.match(head, new RegExp(`property="og:image" content="https://api.coffeepeek.by${checkInPhoto}/variants/v/1/detail.jpeg"`));
    assert.match(head, /property="og:image:width" content="1200"/);
    assert.match(head, /property="og:image:height" content="1600"/);
    assert.match(html, /href="\/coffee-shops\/memories"/);
    assert.match(html, /href="\/users\/maria"/);
    assert.doesNotMatch(html, /href="\/download\//);
    assert.match(html, /href="\/" aria-label="На главную"/);
  });
});

test('home check-in without text or photos describes the brew and uses the fallback image', async () => {
  const home = { ...shopCheckIn, kind: 'Home', shop: null, shopName: '', text: '', rating: null, photos: [],
    username: 'Андрэй', drinkNameRu: 'капучино х2', home: { beanName: 'Перу Valle Sagrado', tasteScore: 5 } };
  await withMock({ isSuccess: true, data: home }, async () => {
    const { html, status } = await renderPublicPage(checkInRequest());
    assert.equal(status, 200);
    assert.match(html, /<title>Кофе дома — Андрэй — coffeepeek\.<\/title>/);
    assert.match(html, /property="og:description" content="Кофе дома — Андрэй. Зерно: Перу Valle Sagrado. Напиток: капучино х2. Оценка: 5 из 5."/);
    assert.match(html, /property="og:image" content="https:\/\/coffeepeek\.by\/images\/social\/coffeepeek-share-v1\.jpg"/);
    assert.doesNotMatch(html, /coffee-shops/);
  });
});

test('a real visit to a cafe named 404 Error is explicit post content, not a missing-page placeholder', async () => {
  const post = { ...shopCheckIn, username: 'alis', shopName: '404 Error', text: '',
    visitedAt: '2026-11-29T08:49:10.925659Z', rating: { coffee: 5, service: 4, place: 3 } };
  await withMock({ isSuccess: true, data: post }, async () => {
    const response = await handler.fetch(checkInRequest());
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, follow');
    assert.match(html, /<h1[^>]*>alis — чекин в кофейне «404 Error»<\/h1>/);
    assert.match(html, /<article aria-label="Публичный чекин">/);
    assert.match(html, /<time datetime="2026-11-29T08:49:10.925659Z">29 ноября 2026 г\.<\/time>/);
    assert.match(html, /<dt>Напиток<\/dt><dd>V60 \/ воронка<\/dd>/);
    assert.match(html, /<dt>Кофе<\/dt><dd>5 из 5<\/dd>/);
    assert.match(html, /<dt>Сервис<\/dt><dd>4 из 5<\/dd>/);
    assert.match(html, /<dt>Атмосфера<\/dt><dd>3 из 5<\/dd>/);
    assert.doesNotMatch(html, /Страница не найдена|Публикация недоступна/);
  });
});

test('a check-in without its own photos falls back to the drink photo', async () => {
  await withMock({ isSuccess: true, data: { ...shopCheckIn, photos: [], drinkPhotoUrl: 'https://media.example/drink.jpg' } }, async () => {
    const { html } = await renderPublicPage(checkInRequest());
    assert.match(html, /property="og:image" content="https:\/\/media.example\/drink.jpg"/);
    assert.doesNotMatch(html, /og:image:width/);
  });
});

test('long check-in text is shortened for previews but kept whole on the page', async () => {
  const text = 'кофе '.repeat(80).trim();
  await withMock({ isSuccess: true, data: { ...shopCheckIn, text } }, async () => {
    const { html } = await renderPublicPage(checkInRequest());
    const description = html.match(/property="og:description" content="([^"]*)"/)[1];
    assert.equal(description.length, 200);
    assert.ok(description.endsWith('…'));
    assert.ok(html.includes(text));
  });
});

test('check-in text and names are escaped in metadata and content', async () => {
  await withMock({ isSuccess: true, data: { ...shopCheckIn, username: '"><b>', text: '<script>alert(1)</script>' } }, async () => {
    const { html } = await renderPublicPage(checkInRequest());
    assert.doesNotMatch(html, /<script>alert|"><b>/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  });
});

for (const status of [404, 429, 503]) {
  test(`check-in HTTP ${status} is preserved with a readable page`, async () => {
    await withMock(null, async () => {
      const response = await handler.fetch(checkInRequest());
      assert.equal(response.status, status);
      const html = await response.text();
      assert.match(html, status === 404 ? /Публикация недоступна/ : /Страница временно недоступна/);
      if (status === 404) assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
      else assert.equal(response.headers.get('Retry-After'), '30');
    }, status);
  });
}

test('malformed check-in IDs are 404 without querying the API', async () => {
  await withMock(null, async calls => {
    const result = await renderPublicPage(checkInRequest('..%2F..%2Fapi%2Fadmin'));
    assert.equal(result.status, 404);
    assert.equal(calls.length, 0);
  });
});

test('check-in unsafe image schemes fall back to default image and 200 responses carry CSP and cache headers', async () => {
  await withMock({
    isSuccess: true,
    data: {
      ...shopCheckIn,
      photos: [{ fullUrl: 'javascript:alert(1)' }],
      drinkPhotoUrl: 'data:text/html,<script>alert(1)</script>',
    },
  }, async () => {
    const response = await handler.fetch(checkInRequest());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
    const csp = response.headers.get('Content-Security-Policy') || '';
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    const html = await response.text();
    assert.doesNotMatch(html, /javascript:/i);
    assert.doesNotMatch(html, /data:text\/html/i);
    assert.match(html, /property="og:image" content="https:\/\/coffeepeek\.by\/images\/social\/coffeepeek-share-v1\.jpg"/);
  });
});

test('a read-only exact bag detail route has a true HTTP result and stays out of indexing', async () => {
  const rule = vercelConfig.rewrites.find(rule => rule.source === '/coffees/:slug');
  assert.equal(rule?.destination, '/api/public-page?page=coffee&slug=:slug');
  await withMock(url => {
    if (url.pathname === '/api/v1/coffees/good') return Response.json({
      isSuccess: true,
      data: { address: { slug: 'good', canonicalPath: '/coffees/good' }, name: 'Гуджи <washed>',
        roaster: { address: { canonicalPath: '/roasters/roast' }, name: 'Roast' } },
    });
    if (url.pathname === '/api/v1/coffees/missing') return new Response(null, { status: 404 });
    if (url.pathname === '/api/v1/coffees/maintenance') return new Response(null, { status: 503, headers: { 'Retry-After': '20' } });
    throw new Error(`Unexpected URL: ${url.href}`);
  }, async () => {
    const load = slug => handler.fetch(new Request(`https://coffeepeek.by/api/public-page?page=coffee&slug=${slug}`));
    const valid = await load('good');
    assert.equal(valid.status, 200);
    assert.equal(valid.headers.get('Cache-Control'), 'no-store');
    assert.equal(valid.headers.get('X-Robots-Tag'), 'noindex, follow');
    const html = await valid.text();
    assert.match(html, /Гуджи &lt;washed&gt;/);
    assert.doesNotMatch(html, /Гуджи <washed>/);
    assert.match(html, /href="\/roasters\/roast"/);
    assert.match(html, /https:\/\/coffeepeek.by\/coffees\/good/);
    const missing = await load('missing');
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('X-Robots-Tag'), 'noindex');
    const unavailable = await load('maintenance');
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('Retry-After'), '20');
  });
});

test('reviewed coffee aliases redirect before serving stale data and agree with client canonical URLs', async () => {
  for (const [from, to] of Object.entries(canonicalAliases)) {
    await withMock(url => {
      assert.equal(url.pathname, `/api/v1${to}`);
      return Response.json({ isSuccess: true, data: {
        address: { slug: to.split('/').pop(), canonicalPath: to }, name: 'Текущая карточка кофе',
      } });
    }, async calls => {
      const request = path => new Request(`https://coffeepeek.by/api/public-page?page=coffee&slug=${path.split('/').pop()}`);
      const redirect = await handler.fetch(request(from));
      assert.equal(redirect.status, 301);
      assert.equal(redirect.headers.get('Location'), to);
      assert.equal(calls.length, 0);
      assert.equal(await redirect.text(), '');
      const target = await handler.fetch(request(to));
      assert.equal(target.status, 200);
      assert.equal(target.headers.get('X-Robots-Tag'), 'noindex, follow');
      const html = await target.text();
      assert.ok(html.includes(`<link rel="canonical" href="https://coffeepeek.by${to}">`));
      assert.equal(calls.length, 1);
    });
  }
});
