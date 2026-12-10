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

beforeEach(() => {
  jest.clearAllMocks();
});

test('DiscoverySearchPage renders public shop search results with redesigned card and infinite scroll without login/favorites', () => {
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
  expect(html).toContain('>III</button>');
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
  expect(html).toContain('href="/roasters/roast"');
  expect(html).toContain('Roast');
  expect(html).toContain('Кофеен: 6');
  expect(html).toContain('Позиций кофе: 10');
});
