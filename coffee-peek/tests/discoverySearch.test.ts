jest.mock('../src/api/core/apiConfig', () => ({ API_BASE_URL: 'https://api.example', API_GATEWAY_URL: 'https://api.example', API_ENDPOINTS: {} }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('../src/lib/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/Mascot', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/discovery/Discovery.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import DiscoverySearchPage from '../src/pages/DiscoverySearchPage';

beforeEach(() => {
  jest.clearAllMocks();
});

test('DiscoverySearchPage renders public shop search results and filters without login/favorites', () => {
  jest.mocked(useQuery).mockImplementation((({ queryKey }: { queryKey: readonly unknown[] }) => {
    const key = queryKey.join(':');
    if (key.includes('cities')) return { data: [{ id: 'minsk', name: 'Минск' }], isPending: false } as never;
    if (key.includes('shop-tags')) return { data: [{ slug: 'laptop-friendly', name: 'С ноутбуком', sortOrder: 1 }], isPending: false } as never;
    if (key.includes('brew-methods')) return { data: [{ id: 'v60', slug: 'v60', name: 'V60' }], isPending: false } as never;
    if (key.includes('roaster')) return { data: [], isPending: false } as never;
    return {
      data: {
        items: [{
          address: { slug: 'paragraph', canonicalPath: '/coffee-shops/paragraph', revision: 1, isAlias: false },
          name: 'Paragraph', city: null, addressLine: 'Минск, пр-т Независимости, 40',
          coverPhoto: null, rating: 4.8, checkInCount: 15, isOpen: true,
          isVisited: null, isFavorite: null, distanceMeters: null,
          tags: [{ slug: 'laptop-friendly', name: 'С ноутбуком', description: null, sortOrder: 1 }],
          matchingMenuItems: [{ drinkSlug: 'cappuccino', name: 'Капучино', brewMethod: 'espresso', price: 8, currency: 'BYN', volumeMl: 250, checkedAtUtc: null }],
        }],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
        pageSize: 24,
      },
      isPending: false,
      isError: false,
    } as never;
  }) as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/search'] }, React.createElement(DiscoverySearchPage, { initialTab: 'shops' })),
  );
  expect(html).toContain('Поиск кофеен');
  expect(html).toContain('href="/coffee-shops/paragraph"');
  expect(html).toContain('Paragraph');
  expect(html).toContain('Капучино: 8 BYN');
  expect(html).toContain('href="/map"');
  for (const forbidden of ['В избранное', 'Был здесь', 'Войти', 'Сохранить']) {
    expect(html).not.toContain(forbidden);
  }
});

test('DiscoverySearchPage renders roasters tab cleanly', () => {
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
