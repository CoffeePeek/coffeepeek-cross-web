jest.mock('../src/api/core/apiConfig', () => ({ API_BASE_URL: 'https://api.example', API_GATEWAY_URL: 'https://api.example', API_ENDPOINTS: {} }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn() } }));
jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('../src/lib/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock('../src/lib/attribution', () => ({ prepareShareUrl: jest.fn(), sharePublicContent: jest.fn() }));
jest.mock('../src/components/PublicAddressPage', () => ({ usePublicResolution: jest.fn() }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/Mascot', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/PhotoLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/discovery/Discovery.css', () => ({}));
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

test('RoasterDetailPage renders roaster info, safe contacts, and linked coffee shops without auth controls', () => {
  jest.mocked(usePublicResolution).mockReturnValue({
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
      availableCoffeeProducts: 9,
      publicAddress: { slug: 'roast', canonicalPath: '/roasters/roast', revision: 1, isAlias: false },
      shops: [{ id: '1801', publicAddress: { slug: '1801', canonicalPath: '/coffee-shops/1801', revision: 1, isAlias: false }, name: '1801 кофе' }],
    },
  });
  jest.mocked(useQuery).mockReturnValue({ isPending: false, isError: false } as never);

  const html = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/roasters/roast'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/roasters/:roasterId', element: React.createElement(RoasterDetailPage) }))),
  );
  expect(html).toContain('Roast');
  expect(html).toContain('Белорусский обжарщик спешелти кофе.');
  expect(html).toContain('href="https://roast.by"');
  expect(html).toContain('href="https://instagram.com/roast_by"');
  expect(html).toContain('href="/coffee-shops/1801"');
  expect(html).toContain('aria-label="Поделиться обжарщиком"');
  expect(html).not.toContain('В избранное');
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
