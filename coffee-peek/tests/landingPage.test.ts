jest.mock('../src/api/discovery', () => ({ searchShops: jest.fn(), searchCoffees: jest.fn(), getCoffeeFilterValues: jest.fn() }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: jest.fn(() => ({ theme: 'dark' })) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/hooks/useLocalCity', () => ({ useLocalCity: jest.fn() }));
jest.mock('../src/hooks/queries/useCheckIns', () => ({ usePublicCheckIns: jest.fn() }));
jest.mock('../src/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/mobile-app', () => ({ MobileAppDownload: () => null }));
jest.mock('../src/components/mobile-app/AppDownloadOptions', () => {
  const react = jest.requireActual('react');
  return { __esModule: true, default: jest.fn(({ layout }: { layout?: string }) => react.createElement('nav', { 'aria-label': 'Способы установки', 'data-layout': layout },
    react.createElement('a', { href: '/download/android' }, 'Google Play'),
    react.createElement('a', { href: '/download/ios' }, 'App Store'),
    react.createElement('a', { href: '/download/apk' }, 'APK'),
  )) };
});
jest.mock('../src/pages/LandingPage.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { searchCoffees, searchShops } from '../src/api/discovery';
import { usePublicCheckIns } from '../src/hooks/queries/useCheckIns';
import { useLocalCity } from '../src/hooks/useLocalCity';
import { useTheme } from '../src/contexts/ThemeContext';
import { usePageTitle } from '../src/hooks/usePageTitle';
import LandingPage from '../src/pages/LandingPage';
import AppDownloadOptions from '../src/components/mobile-app/AppDownloadOptions';

const render = () => renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(LandingPage))).replaceAll('<!-- -->', '');

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useTheme).mockReturnValue({ theme: 'dark' } as never);
});

test('homepage presents the app and offers installation without web discovery or account links', () => {
  const html = render();
  expect(html).toContain('Хороший кофе.');
  expect(html).toContain('В твоём городе.');
  expect(html).toContain('href="/download"');
  expect(html).toContain('Все способы установки');
  for (const href of ['/search', '/map', '/feed', '/shops', '/coffees', '/roasters', '/cities/', '/profile', '/settings', '/login', '/register']) {
    expect(html).not.toContain(`href="${href}`);
  }
  expect(html).not.toContain('<footer');
});

test('hero offers three inline installation channels instead of generic download and learn-more actions', () => {
  const html = render();
  const hero = html.slice(html.indexOf('aria-labelledby="landing-title"'), html.indexOf('id="features"'));
  for (const [label, href] of [['Google Play', '/download/android'], ['App Store', '/download/ios'], ['APK', '/download/apk']]) {
    expect(hero).toContain(`href="${href}">${label}</a>`);
  }
  expect(jest.mocked(AppDownloadOptions).mock.calls[0][0]).toMatchObject({ layout: 'inline' });
  expect(hero).not.toContain('Скачать приложение');
  expect(hero).not.toContain('Узнать больше');
  expect(hero).not.toContain('href="#features"');
});

test('marketing content does not query a city, discovery data, or recent check-ins', () => {
  const html = render();
  expect(useQuery).not.toHaveBeenCalled();
  expect(useLocalCity).not.toHaveBeenCalled();
  expect(usePublicCheckIns).not.toHaveBeenCalled();
  expect(searchShops).not.toHaveBeenCalled();
  expect(searchCoffees).not.toHaveBeenCalled();
  expect(html).not.toContain('landing-map-placeholder');
  expect(html).not.toContain('В каталоге пока нет кофе.');
  expect(html).not.toContain('Не удалось загрузить чекины.');
});

test('FAQ describes app features and direct public viewing without claiming a web catalog', () => {
  const html = render();
  expect(html.match(/<details /g)).toHaveLength(4);
  expect(html).toContain('В приложении CoffeePeek.');
  expect(html).toContain('Ссылки на кофейни, чекины и публичные профили открываются в браузере.');
  expect(html).toContain('Открытые страницы по ссылке можно смотреть без аккаунта.');
  expect(usePageTitle).toHaveBeenCalledWith('Кофейный гид и впечатления о кофе', expect.objectContaining({ description: expect.stringContaining('приложение') }));
});

test.each(['dark', 'light'] as const)('static app screenshots and illustrations follow the %s theme without interactive previews', theme => {
  jest.mocked(useTheme).mockReturnValue({ theme } as never);
  const html = render();
  for (const screen of ['shops', 'map', 'feed']) expect(html).toContain(`/images/app-screenshots/${screen}-${theme}.webp`);
  expect(html).toContain('aria-hidden="true" inert=""');
  expect(html).toContain('/maskot-props/maskot-with-magnifying-glass.png');
  expect(html).toContain('/maskot-props/maskot-wthi-cup.png');
  expect(html).not.toContain('Скриншот приложения');
});
