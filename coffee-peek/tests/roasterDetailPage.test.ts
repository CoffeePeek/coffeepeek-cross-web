jest.mock('../src/api/core/apiConfig', () => ({ API_BASE_URL: 'https://api.example', API_GATEWAY_URL: 'https://api.example', API_ENDPOINTS: {} }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('../src/lib/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock('../src/lib/attribution', () => ({ prepareShareUrl: jest.fn(), sharePublicContent: jest.fn() }));
jest.mock('../src/lib/analytics', () => ({ captureAnalyticsEvent: jest.fn() }));
jest.mock('../src/components/shelf/RoasterCoffeeShelf.css', () => ({}));
jest.mock('../src/hooks/useEntityDetailAnalytics', () => ({ useEntityDetailAnalytics: jest.fn() }));
jest.mock('../src/hooks/useFeatureExposure', () => ({ useFeatureExposure: () => undefined }));
jest.mock('../src/components/PublicAddressPage', () => ({ usePublicResolution: jest.fn() }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/Mascot', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/PhotoLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/discovery/Discovery.css', () => ({}));
jest.mock('../src/pages/UserProfilePage.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePublicResolution } from '../src/components/PublicAddressPage';
import RoasterDetailPage from '../src/pages/RoasterDetailPage';

beforeEach(() => {
  jest.clearAllMocks();
});

const baseResolution = {
  id: 'roast',
  reload: jest.fn(),
  data: {
    id: 'roast',
    name: 'Roast',
    about: 'Белорусский обжарщик спешелти кофе.',
    location: { address: 'Минск, ул. Октябрьская, 16' },
    contact: { siteLink: 'roast.by', instagramLink: '@roast_by' },
    tags: [{ slug: 'filter', name: 'Под фильтр' }],
    photos: [],
    coffeeShopsCount: 3,
    availableCoffeeProducts: 2,
    coffeeShelf: {
      shelfVersion: 'list-first', initialLimit: 9, pageSize: 18, totalAvailableCount: 2, hasMore: true,
      items: [{
        id: 'real-id', slug: 'ethiopia-guji', name: 'Эфиопия Гуджи',
        image: { presentation: 'card', fallbackUrl: null },
        subtitle: 'Эфиопия · Мытая', minPrice: 29, currency: 'BYN', weightGrams: 250,
      }],
      previewItems: [{ id: 'preview-id', slug: 'next', name: 'Preview pack', image: { presentation: 'card' } }],
    },
    publicAddress: { slug: 'roast', canonicalPath: '/roasters/roast', revision: 1, isAlias: false },
    shops: [{ id: '1801', publicAddress: { slug: '1801', canonicalPath: '/coffee-shops/1801', revision: 1, isAlias: false }, name: '1801 кофе' }],
  },
};

test('RoasterDetailPage renders profile-style overview, shared ContactLinksCard, and Кофе | Кофейни segmented control', () => {
  jest.mocked(usePublicResolution).mockReturnValue(baseResolution);
  jest.mocked(useQuery).mockReturnValue({ isPending: false, isError: false } as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/roasters/roast'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/roasters/:roasterId', element: React.createElement(RoasterDetailPage) }))),
  );
  expect(html).toContain('public-profile');
  expect(html).toContain('Roast');
  expect(html).toContain('Белорусский обжарщик спешелти кофе.');
  expect(html).toContain('Контакты');
  expect(html).toContain('href="https://roast.by/"');
  expect(html).toContain('href="https://instagram.com/roast_by"');
  expect(html).toContain('role="tablist"');
  expect(html).toContain('Кофе');
  expect(html).toContain('Кофейни');
  expect(html).toContain('Эфиопия Гуджи');
  expect(html).toContain('href="/coffees/ethiopia-guji"');
  expect(html).not.toContain('href="/coffees/next"');
  expect(html).toContain('Показать всё');
  expect(useQuery).toHaveBeenCalledTimes(1);
  expect(useQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['roaster', 'detail', 'roast'], enabled: false }));
  expect(html).toContain('от 29 BYN');
  expect(html).toContain('250 г');
  expect(html).toContain('aria-label="Поделиться обжарщиком"');
  expect(html).not.toContain('В избранное');
});

test('RoasterDetailPage renders linked coffee shops when Кофейни tab is active', () => {
  jest.mocked(usePublicResolution).mockReturnValue(baseResolution);
  jest.mocked(useQuery).mockReturnValue({ isPending: false, isError: false, data: { items: [], totalItems: 0 } } as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/roasters/roast?tab=shops'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/roasters/:roasterId', element: React.createElement(RoasterDetailPage) }))),
  );
  expect(html).toContain('href="/coffee-shops/1801"');
  expect(html).toContain('1801 кофе');
});

test('RoasterDetailPage renders 404 state when roaster is missing', () => {
  jest.mocked(usePublicResolution).mockReturnValue(null);
  jest.mocked(useQuery).mockReturnValue({ isPending: false, isError: true, error: { status: 404 } } as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/roasters/unknown'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/roasters/:roasterId', element: React.createElement(RoasterDetailPage) }))),
  );
  expect(html).toContain('Обжарщик не найден');
  expect(html).toContain('href="/roasters"');
});

test('empty versioned shelf shows a working roaster site without a fake preview', () => {
  jest.mocked(usePublicResolution).mockReturnValue({
    ...baseResolution, data: { ...baseResolution.data,
      coffeeShelf: { ...baseResolution.data.coffeeShelf, items: [], previewItems: [], totalAvailableCount: 0, hasMore: false } },
  });
  jest.mocked(useQuery).mockReturnValue({ isPending: false, isError: false } as never);
  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/roasters/roast'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/roasters/:roasterId', element: React.createElement(RoasterDetailPage) }))),
  );
  expect(html).toContain('Пока нет кофе в наличии');
  expect(html).toContain('https://roast.by/');
  expect(html).toContain('Сайт обжарщика');
  expect(html).not.toContain('Показать всё');
});
