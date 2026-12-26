jest.mock('../src/api/core/apiConfig', () => ({ API_BASE_URL: 'https://api.example', API_GATEWAY_URL: 'https://api.example', API_ENDPOINTS: {} }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('../src/lib/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/Mascot', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/discovery/Discovery.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn(), useInfiniteQuery: jest.fn() }));
jest.mock('../src/hooks/useLoadMoreOnScroll', () => ({ useLoadMoreOnScroll: () => ({ current: null }) }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import DiscoverySearchPage from '../src/pages/DiscoverySearchPage';
import { httpClient } from '../src/api/core/httpClient';

beforeEach(() => {
  jest.clearAllMocks();
});

test('DiscoverySearchPage renders public shop cards, mobile quick filters and infinite scroll', () => {
  jest.mocked(useQuery).mockImplementation((({ queryKey }: { queryKey: readonly unknown[] }) => {
    const key = queryKey.join(':');
    if (key.includes('cities')) return { data: [{ id: 'minsk', name: 'Минск' }], isPending: false } as never;
    if (key.includes('shop-tags')) return { data: [{ slug: 'laptop-friendly', name: 'С ноутбуком', sortOrder: 1 }], isPending: false } as never;
    if (key.includes('brew-methods')) return { data: [{ id: 'v60', slug: 'v60', name: 'V60' }], isPending: false } as never;
    return { data: [], isPending: false } as never;
  }) as never);

  jest.mocked(useInfiniteQuery).mockReturnValue({
    data: {
      pages: [{
        items: [{
          address: { slug: 'paragraph', canonicalPath: '/coffee-shops/paragraph', revision: 1, isAlias: false },
          name: 'Paragraph', city: null, addressLine: 'Минск, пр-т Независимости, 40',
          coverPhoto: null, rating: 4.8, checkInCount: 15, isOpen: true, coffeeWave: 3,
          isVisited: null, isFavorite: null, distanceMeters: null,
          tags: [
            { slug: 'roastery', name: 'Roastery', description: null, sortOrder: 1 },
            { slug: 'laptop-friendly', name: 'Laptop Friendly', description: null, sortOrder: 2 },
          ],
          matchingMenuItems: [{ drinkSlug: 'cappuccino', name: 'Капучино', brewMethod: 'espresso', price: 8, currency: 'BYN', volumeMl: 250, checkedAtUtc: null }],
        }],
        totalItems: 30,
        totalPages: 2,
        currentPage: 1,
        pageSize: 24,
      }],
      pageParams: [1],
    },
    isPending: false,
    isError: false,
    hasNextPage: true,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: jest.fn(),
    refetch: jest.fn(),
  } as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/search'] }, React.createElement(DiscoverySearchPage, { initialTab: 'shops' })),
  );
  expect(html).toContain('Поиск кофеен');
  expect(html).toContain('href="/coffee-shops/paragraph"');
  expect(html).toContain('Paragraph');
  expect(html).toContain('4.8');
  expect(html).toContain('(15)');
  expect(html).toContain('Открыто');
  expect(html).toContain('Roastery · Laptop Friendly');
  expect(html).toContain('Капучино: 8 BYN');
  expect(html).not.toContain('href="/map"');
  expect(html).not.toContain('Далее');
  expect(html).not.toContain('Назад');
  expect(html).toContain('aria-label="Быстрые фильтры кофеен"');
  const toolbarStart = html.indexOf('class="discovery-search-toolbar"');
  const quickFiltersStart = html.indexOf('aria-label="Быстрые фильтры кофеен"');
  expect(toolbarStart).toBeGreaterThan(-1);
  const toolbar = html.slice(toolbarStart, quickFiltersStart);
  expect(toolbar).toContain('type="search"');
  expect(toolbar).toContain('id="quick-city-select"');
  expect(toolbar).toContain('aria-controls="search-filters-dialog"');
  expect(html).toMatch(/aria-live="polite" class="sr-only"[^>]*><span>Найдено кофеен: 30/);

  for (const label of ['Рядом', 'Открыто', 'Новые', 'Уже был', 'Избранное', 'Specialty', 'Кофейня', 'Кафе']) {
    expect(html).toContain(`${label}</button>`);
  }
  expect(html).toContain('>III</span>');
  expect(html).not.toContain('>3-я волна<');
  for (const forbidden of ['В избранное', 'Был здесь', 'Войти', 'Сохранить']) {
    expect(html).not.toContain(forbidden);
  }
});

test('DiscoverySearchPage renders roasters tab cleanly', () => {
  jest.mocked(useInfiniteQuery).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: jest.fn(),
    refetch: jest.fn(),
  } as never);
  jest.mocked(useQuery).mockImplementation((({ queryKey }: { queryKey: readonly unknown[] }) => {
    const key = queryKey.join(':');
    if (key === 'roaster:detail:roast') return { data: { about: 'Обжариваем кофе каждый день', photos: [] } } as never;
    if (key.includes('roaster-tags')) return { data: [{ slug: 'filter', name: 'Под фильтр' }], isPending: false } as never;
    if (key.includes('roasters')) {
      return {
        data: [{
          address: { slug: 'roast', canonicalPath: '/roasters/roast', revision: 1, isAlias: false },
          name: 'Roast', photoUrl: null, coverPhoto: null,
          tags: [{ slug: 'filter', name: 'Под фильтр', description: null, sortOrder: 1 }],
          coffeeShopsCount: 6, coffeeProductsCount: 12, availableCoffeeProducts: 10,
        }],
        isPending: false,
        isError: false,
      } as never;
    }
    return { data: [], isPending: false } as never;
  }) as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/roasters'] }, React.createElement(DiscoverySearchPage, { initialTab: 'roasters' })),
  );
  expect(html).toContain('Обжарщики кофе');
  expect(html).toContain('aria-label="Поиск обжарщиков"');
  expect(html).not.toContain('discovery-search-toolbar');
  expect(html).not.toContain('id="quick-city-select"');
  expect(html).toContain('href="/roasters/roast"');
  expect(html).toContain('Roast');
  expect(html).toContain('aria-label="Кофейни: 6"');
  expect(html).toContain('aria-label="Каталог: 12"');
  expect(html).toContain('Обжариваем кофе каждый день');
  expect(html).not.toContain('roaster-sort');
  expect(html).not.toContain('Сортировка:');
});

test.each([
  ['', ['zebra', 'alpha', 'beta']],
  ['?sort=name_asc', ['zebra', 'alpha', 'beta']],
  ['?sort=assortment_desc', ['zebra', 'alpha', 'beta']],
  ['?tags=online', ['zebra', 'alpha', 'beta']],
])('roaster search keeps mobile server order even for legacy sort links: %s', (search, expected) => {
  jest.mocked(useInfiniteQuery).mockReturnValue({ isPending: false } as never);
  jest.mocked(useQuery).mockImplementation((({ queryKey }: { queryKey: readonly unknown[] }) => {
    if (queryKey.join(':') !== 'discovery:roasters') return { data: [], isPending: false } as never;
    return { data: [
      { slug: 'zebra', name: 'Zebra', products: 12, available: 2 },
      { slug: 'alpha', name: 'Alpha', products: 3, available: 3 },
      { slug: 'beta', name: 'Beta', products: 20, available: 1 },
    ].map(({ slug, name, products, available }) => ({
      address: { slug, canonicalPath: `/roasters/${slug}`, revision: 1, isAlias: false }, name,
      photoUrl: null, coverPhoto: null, coffeeShopsCount: 0, coffeeProductsCount: products, availableCoffeeProducts: available,
      tags: [{ slug: 'online', name: 'Онлайн-заказ' }],
    })), isPending: false } as never;
  }) as never);
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [`/roasters${search}`] }, React.createElement(DiscoverySearchPage, { initialTab: 'roasters' })));
  const paths = [...html.matchAll(/href="\/roasters\/([a-z]+)"/g)].map(match => match[1]);
  expect(paths).toEqual(expected);
  expect(html).toContain('aria-label="Кофейни: —"');
  expect(html).not.toContain('roaster-sort');
});

test('mobile nearby and new quick filters survive URL restoration and reach the public search request', async () => {
  jest.mocked(useInfiniteQuery).mockReturnValue({ isPending: false } as never);
  jest.mocked(useQuery).mockReturnValue({ data: [], isPending: false } as never);
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, {
    initialEntries: ['/search?isNew=true&isOpen=true&lat=53.9&lon=27.56&type=coffee-bar&q=coffee'],
  }, React.createElement(DiscoverySearchPage)));
  const options = jest.mocked(useInfiniteQuery).mock.calls.at(-1)![0] as unknown as {
    queryFn: (context: { pageParam: number; signal: AbortSignal }) => Promise<unknown>;
  };
  jest.mocked(httpClient.post).mockResolvedValue({ data: { items: [] } } as never);
  const signal = new AbortController().signal;
  await options.queryFn({ pageParam: 1, signal });
  expect(httpClient.post).toHaveBeenLastCalledWith('/api/v1/coffee-shops/search', {
    q: 'coffee', filters: { isNew: true, isOpen: true, origin: { latitude: 53.9, longitude: 27.56 }, radiusKm: 3, type: 'coffee-bar' },
    sort: 'distance_asc', page: 1, pageSize: 24,
  }, { requiresAuth: false, signal });
  expect(html).toContain('aria-pressed="true"');
});

test('a metro page requests shops around its station and marks itself among the stations', async () => {
  jest.mocked(useInfiniteQuery).mockReturnValue({ isPending: false } as never);
  jest.mocked(useQuery).mockReturnValue({ data: [], isPending: false } as never);
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/cities/minsk/metro/vostok'] }, React.createElement(DiscoverySearchPage)));
  const options = jest.mocked(useInfiniteQuery).mock.calls.at(-1)![0] as unknown as {
    queryFn: (context: { pageParam: number; signal: AbortSignal }) => Promise<unknown>;
  };
  jest.mocked(httpClient.post).mockResolvedValue({ data: { items: [] } } as never);
  await options.queryFn({ pageParam: 1, signal: new AbortController().signal });
  expect(httpClient.post).toHaveBeenLastCalledWith('/api/v1/coffee-shops/search', expect.objectContaining({
    filters: { city: 'minsk', origin: { latitude: 53.93445, longitude: 27.65135 }, radiusKm: 0.7 }, sort: 'distance_asc',
  }), expect.anything());
  expect(html).toContain('Кофейни у метро «Восток»');
  expect(html).toMatch(/href="\/cities\/minsk\/metro\/vostok" aria-current="page"/);
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
});
