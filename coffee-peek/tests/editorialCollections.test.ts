jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.example',
  API_GATEWAY_URL: 'https://api.example',
  API_ENDPOINTS: {
    EDITORIAL_COLLECTIONS: {
      LIST: '/api/v1/editorial-collections',
      BY_SLUG: (slug: string) => `/api/v1/editorial-collections/${encodeURIComponent(slug)}`,
    },
  },
}));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn() } }));
jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('../src/lib/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock('../src/lib/attribution', () => ({ prepareShareUrl: jest.fn(), sharePublicContent: jest.fn() }));
jest.mock('../src/seo/shopMetadata.mjs', () => ({ getShopUtcOffsetMinutes: () => 180 }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/mobile-app', () => ({ MobileAppDownload: () => null }));
jest.mock('../src/components/Mascot', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/discovery/Discovery.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { httpClient } from '../src/api/core/httpClient';
import {
  getAllEditorialCollections,
  getEditorialCollectionBySlug,
  mergeEditorialCollections,
  resolveEditorialCoverUrl,
} from '../src/api/editorialCollections';
import PicksPage from '../src/pages/PicksPage';
import PickDetailPage from '../src/pages/PickDetailPage';

const getMock = httpClient.get as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

test('resolveEditorialCoverUrl resolves API-relative paths and rejects unsafe schemes', () => {
  expect(resolveEditorialCoverUrl('/api/v1/editorial-collections/one/cover/p1?variant=card', 'https://api.example'))
    .toBe('https://api.example/api/v1/editorial-collections/one/cover/p1?variant=card');
  expect(resolveEditorialCoverUrl('https://cdn.example/cover.jpg')).toBe('https://cdn.example/cover.jpg');
  expect(resolveEditorialCoverUrl('javascript:alert(1)')).toBeNull();
  expect(resolveEditorialCoverUrl('//evil.example/cover.jpg')).toBeNull();
  expect(resolveEditorialCoverUrl('/relative/other.jpg')).toBeNull();
});

test('mergeEditorialCollections deduplicates across cities and preserves sortOrder', () => {
  const merged = mergeEditorialCollections([
    [
      { id: '2', slug: 'mova', canonicalPath: '/picks/mova', title: 'Мова і кава', scope: 'Global', sortOrder: 2, visibleShopCount: 2 },
    ],
    [
      { id: '1', slug: 'minsk', canonicalPath: '/picks/minsk', title: 'Первый кофе в Минске', scope: 'City', cityName: 'Минск', sortOrder: 1, visibleShopCount: 8 },
      { id: '2', slug: 'mova', canonicalPath: '/picks/mova', title: 'Мова і кава', scope: 'Global', sortOrder: 2, visibleShopCount: 2 },
    ],
  ]);
  expect(merged.map(item => item.slug)).toEqual(['minsk', 'mova']);
});

test('getAllEditorialCollections queries global and per-city endpoints anonymously', async () => {
  getMock.mockImplementation(async (_url: string, opts?: { params?: { citySlug?: string } }) => ({
    isSuccess: true,
    data: {
      items: opts?.params?.citySlug === 'minsk'
        ? [{ id: '1', slug: 'minsk-1', canonicalPath: '/picks/minsk-1', title: 'Первый кофе', scope: 'City', sortOrder: 1, visibleShopCount: 5 }]
        : [{ id: '2', slug: 'global-1', canonicalPath: '/picks/global-1', title: 'Мова і кава', scope: 'Global', sortOrder: 2, visibleShopCount: 2 }],
    },
  }));
  const items = await getAllEditorialCollections([{ id: 'minsk' }]);
  expect(items.map(item => item.slug)).toEqual(['minsk-1', 'global-1']);
  expect(getMock).toHaveBeenCalledTimes(2);
  expect(getMock.mock.calls[0][1]).toMatchObject({ requiresAuth: false });
});

test('getEditorialCollectionBySlug requests the full 50-shop limit and preserves branches with the same name', async () => {
  const items = Array.from({ length: 50 }, (_, index) => {
    const slug = `shop-${index + 1}`;
    return {
      shopId: slug,
      address: { slug, canonicalPath: `/coffee-shops/${slug}`, revision: 1, isAlias: false },
      name: 'Филиал одной сети',
    };
  });
  getMock.mockImplementationOnce(async (_path, { params }) => ({
    data: {
      id: '1', slug: 'minsk-1', canonicalPath: '/picks/minsk-1', title: 'Подборка',
      scope: 'City', sortOrder: 1, visibleShopCount: items.length,
      items: items.slice(0, params?.limit ?? 20),
      nextCursor: params?.limit === 50 ? null : 'more',
    },
  }));
  const signal = new AbortController().signal;
  const detail = await getEditorialCollectionBySlug('minsk-1', signal);
  expect(getMock).toHaveBeenCalledTimes(1);
  expect(getMock).toHaveBeenCalledWith('/api/v1/editorial-collections/minsk-1', {
    params: { limit: 50 }, requiresAuth: false, signal,
  });
  expect(detail.items).toEqual(items);
  expect(detail.nextCursor).toBeNull();
});

test('PicksPage renders editorial collection cards and city filter pills without auth controls', () => {
  jest.mocked(useQuery).mockImplementation((({ queryKey }: { queryKey: readonly unknown[] }) => {
    if (queryKey[0] === 'catalogs') {
      return { data: [{ id: 'minsk', name: 'Минск' }], isPending: false } as never;
    }
    return {
      data: [
        {
          id: '1', slug: 'minsk-1', canonicalPath: '/picks/minsk-1', title: 'Первый кофе в Минске',
          description: 'Описание подборки', scope: 'City', cityName: 'Минск', sortOrder: 1, visibleShopCount: 8,
          cover: { photoId: 'p1', url: '/api/v1/editorial-collections/minsk-1/cover/p1' },
        },
      ],
      isPending: false,
      isError: false,
    } as never;
  }) as never);

  const html = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/picks'] }, React.createElement(PicksPage)));
  expect(html).toContain('Подборки кофеен');
  expect(html).not.toContain('>Поиск кофеен</a>');
  expect(html).not.toContain('>На карте</a>');
  expect(html).toContain('Все города');
  expect(html).toContain('Минск');
  expect(html).toContain('Первый кофе в Минске');
  expect(html).toContain('href="/picks/minsk-1"');
  expect(html).toContain('src="https://api.example/api/v1/editorial-collections/minsk-1/cover/p1"');
});

test('PickDetailPage renders curator quote note and shop links cleanly', () => {
  jest.mocked(useQuery).mockImplementation((({ queryKey }: { queryKey: readonly unknown[] }) => {
    if (queryKey[1] === 'detail') {
      return {
        data: {
          id: 'g1', slug: 'mova', canonicalPath: '/picks/mova', title: 'Мова і кава',
          description: 'Кофейни, где говорят по-белорусски.', scope: 'Global', sortOrder: 2, visibleShopCount: 1,
          cover: { photoId: 'p1', url: '/api/v1/editorial-collections/mova/cover/p1' },
          items: [{
            shopId: 's1',
            address: { slug: 'mroya', canonicalPath: '/coffee-shops/mroya', revision: 1, isAlias: false },
            name: 'Мроя', cityName: 'Минск', streetAddress: 'просп. Независимости, 43',
            rating: 5, checkInCount: 5, isOpen: true, note: 'Заходите за фильтром и разговором.',
          }],
        },
        isPending: false,
        isError: false,
      } as never;
    }
    return { data: { items: [] } } as never;
  }) as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/picks/mova'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/picks/:slug', element: React.createElement(PickDetailPage) }))),
  );
  expect(html).toContain('Мова і кава');
  expect(html).toContain('href="/coffee-shops/mroya"');
  expect(html).toContain('Заходите за фильтром и разговором.');
  expect(html).toContain('aria-label="Поделиться подборкой"');
});
