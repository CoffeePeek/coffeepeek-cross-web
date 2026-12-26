jest.mock('../src/api/discovery', () => ({ searchShops: jest.fn(), searchCoffees: jest.fn(), getCoffeeFilterValues: jest.fn() }));
jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.example',
  API_GATEWAY_URL: 'https://api.example',
  API_ENDPOINTS: { EDITORIAL_COLLECTIONS: { LIST: '/api/v1/editorial-collections', BY_SLUG: (s: string) => `/api/v1/editorial-collections/${s}` } },
}));
jest.mock('../src/api/editorialCollections', () => ({
  getEditorialCollections: jest.fn(),
  resolveEditorialCoverUrl: (url?: string | null) => (url ? `https://api.example${url}` : null),
}));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: jest.fn(() => ({ theme: 'dark' })) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/hooks/queries/useCheckIns', () => ({ usePublicCheckIns: jest.fn() }));
jest.mock('../src/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/mobile-app', () => ({ MobileAppDownload: () => null }));
jest.mock('../src/components/mobile-app/AppDownloadOptions', () => {
  const react = jest.requireActual('react');
  return {
    __esModule: true,
    default: jest.fn(({ layout }: { layout?: string }) =>
      react.createElement('nav', { 'aria-label': 'Способы установки', 'data-layout': layout },
        react.createElement('a', { href: '/download/android' }, 'Google Play'),
        react.createElement('a', { href: '/download/ios' }, 'App Store'),
        react.createElement('a', { href: '/download/apk' }, 'APK'),
      ),
    ),
  };
});
jest.mock('../src/pages/LandingPage.css', () => ({}));
jest.mock('../src/components/discovery/Discovery.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { searchCoffees, searchShops } from '../src/api/discovery';
import { usePublicCheckIns } from '../src/hooks/queries/useCheckIns';
import { useTheme } from '../src/contexts/ThemeContext';
import { usePageTitle } from '../src/hooks/usePageTitle';
import cityCatalog from '../src/seo/cityCatalog.json';
import LandingPage from '../src/pages/LandingPage';
import AppDownloadOptions from '../src/components/mobile-app/AppDownloadOptions';

const render = () =>
  renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(LandingPage))).replaceAll('<!-- -->', '');

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useTheme).mockReturnValue({ theme: 'dark' } as never);
  jest.mocked(useQuery).mockReturnValue({
    data: {
      items: [
        {
          id: 'pick-1',
          slug: 'minsk-first',
          canonicalPath: '/picks/minsk-first',
          title: 'Первый кофе в Минске',
          description: '8 кофеен для знакомства с городом',
          scope: 'City',
          cityName: 'Минск',
          sortOrder: 1,
          visibleShopCount: 8,
          cover: { photoId: 'p1', url: '/api/v1/editorial-collections/minsk-first/cover/p1' },
        },
      ],
    },
  } as never);
});

test('homepage presents the app, public discovery hubs, and editorial picks preview without account links', () => {
  const html = render();
  expect(html).toContain('Хороший кофе.');
  expect(html).toContain('В твоём городе.');
  expect(html).toContain('href="/shops"');
  expect(html).toContain('href="/picks"');
  expect(html).toContain('href="/map"');
  expect(html).toContain('href="/roasters"');
  expect(html).toContain('href="/picks/minsk-first"');
  expect(html).toContain('Первый кофе в Минске');
  expect(html).toContain('href="/download"');
  expect(html).toContain('Все способы установки');
  for (const href of ['/feed', '/coffees', '/profile', '/settings', '/login', '/register']) {
    expect(html).not.toContain(`href="${href}`);
  }
  expect(html).not.toContain('<footer');
});

test('hero offers three inline installation channels instead of generic download and learn-more actions', () => {
  const html = render();
  const hero = html.slice(html.indexOf('aria-labelledby="landing-title"'), html.indexOf('id="explore"'));
  for (const [label, href] of [['Google Play', '/download/android'], ['App Store', '/download/ios'], ['APK', '/download/apk']]) {
    expect(hero).toContain(`href="${href}">${label}</a>`);
  }
  expect(jest.mocked(AppDownloadOptions).mock.calls[0][0]).toMatchObject({ layout: 'inline' });
  expect(hero).not.toContain('Скачать приложение');
  expect(hero).not.toContain('Узнать больше');
  expect(hero).not.toContain('href="#features"');
});

test('landing does not run heavy shop search or check-in queries and uses only lightweight editorial preview', () => {
  const html = render();
  expect(useQuery).toHaveBeenCalledTimes(1);
  expect(usePublicCheckIns).not.toHaveBeenCalled();
  expect(searchShops).not.toHaveBeenCalled();
  expect(searchCoffees).not.toHaveBeenCalled();
  expect(html).not.toContain('landing-map-placeholder');
});

test('FAQ describes app features and public discovery without claiming account features on web', () => {
  const html = render();
  expect(html.match(/<details /g)).toHaveLength(4);
  expect(html).toContain('На сайте открыты поиск кофеен, обжарщиков, подборки и карта.');
  expect(usePageTitle).toHaveBeenCalledWith(
    'CoffeePeek — кофейни Минска и Беларуси: карта, меню и отзывы',
    expect.objectContaining({ description: expect.stringContaining('Минска и Беларуси') }),
  );
});

test.each(['dark', 'light'] as const)('static app screenshots and illustrations follow the %s theme without interactive previews', theme => {
  jest.mocked(useTheme).mockReturnValue({ theme } as never);
  const html = render();
  for (const screen of ['shops', 'map', 'feed']) expect(html).toContain(`/images/app-screenshots/${screen}-${theme}.webp`);
  expect(html).toContain('aria-hidden="true" inert=""');
  expect(html).toContain('/maskot-props/maskot-with-magnifying-glass.webp');
  expect(html).toContain('/maskot-props/maskot-wthi-cup.webp');
  expect(html).not.toContain('Скриншот приложения');
});

test('city links remain independent of picks, including the specialty route', () => {
  jest.mocked(useQuery).mockReturnValue({ data: { items: [] } } as never);
  const html = render();
  const start = html.indexOf('aria-labelledby="landing-cities-title"');
  const cities = html.slice(start, html.indexOf('</nav>', start));
  expect(cities).toContain('Кофейни по городам');
  for (const city of cityCatalog) {
    expect(cities).toContain(`href="/cities/${city.slug}"`);
    expect(cities).toContain(`</span>${city.name}</a>`);
  }
  expect(cities).toContain('href="/cities/minsk/specialty"');
  expect(html).not.toContain('aria-labelledby="landing-picks-title"');
});

test('landing picks have one labelled link per cover with city and shop count outside the photo', () => {
  const html = render();
  const picks = html.slice(html.indexOf('aria-labelledby="landing-picks-title"'), html.indexOf('id="features"'));
  expect(picks).toContain('aria-label="Все подборки"');
  expect(picks).toContain('href="/picks"');
  expect(picks.match(/href="\/picks\/minsk-first"/g)).toHaveLength(1);
  expect(picks).toContain('alt=""');
  expect(picks).toContain('Первый кофе в Минске</h4>');
  expect(picks).toContain('Минск · 8 кофеен');
  expect(picks).not.toContain('discovery-pill-glass');
});
