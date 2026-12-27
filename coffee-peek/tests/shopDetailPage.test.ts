jest.mock('../src/components/PublicAddressPage', () => ({ usePublicResolution: () => null }));
jest.mock('../src/hooks/useShopData', () => ({ useShopData: jest.fn() }));
jest.mock('../src/hooks/queries/useCheckIns', () => ({ usePublicCheckIns: jest.fn() }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/hooks/useEntityDetailAnalytics', () => ({ useEntityDetailAnalytics: jest.fn() }));
jest.mock('../src/hooks/useFeatureExposure', () => ({ useFeatureExposure: () => undefined }));
jest.mock('../src/hooks/useDesktopShopLayout', () => ({ useDesktopShopLayout: jest.fn(() => false) }));
jest.mock('../src/hooks/useLoadMoreOnScroll', () => ({ useLoadMoreOnScroll: () => undefined }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({ user: { id: 'signed-in-user', roles: ['User'] }, isLoading: false }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/seo/shopMetadata.mjs', () => ({
  buildShopMetadata: (shop: { name: string }) => ({ title: shop.name }), getShopUtcOffsetMinutes: () => 180,
}));
jest.mock('../src/lib/analytics', () => ({ captureAnalyticsEvent: jest.fn() }));
jest.mock('../src/lib/attribution', () => ({ prepareShareUrl: jest.fn(), sharePublicContent: jest.fn() }));
jest.mock('../src/utils/geolocation', () => ({ getDeviceLocation: jest.fn(), getLocationLifetime: jest.fn() }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: {} }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {} }));
jest.mock('@tanstack/react-query', () => ({ ...jest.requireActual('@tanstack/react-query'), useQuery: jest.fn() }));
jest.mock('../src/utils/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('../src/components/PhotoLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/pages/CoffeeShopPage.css', () => ({}));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useShopData } from '../src/hooks/useShopData';
import { usePublicCheckIns } from '../src/hooks/queries/useCheckIns';
import { useDesktopShopLayout } from '../src/hooks/useDesktopShopLayout';
import { useEntityDetailAnalytics } from '../src/hooks/useEntityDetailAnalytics';
import CoffeeShopPage from '../src/pages/CoffeeShopPage';
import type { CheckInDto, DetailedCoffeeShop } from '../src/api/coffeeshop';

const address = { slug: 'public-cafe', canonicalPath: '/coffee-shops/public-cafe', revision: 1, isAlias: false };
const photo = (fullUrl: string | null, sortIndex: number) => ({ id: `photo-${sortIndex}`, storageKey: `photo-${sortIndex}`, fileName: 'fixture.jpg', fullUrl, sortIndex, contentType: 'image/jpeg', sizeBytes: 0, ownerId: 'fixture', uploadedAt: '2026-12-01T10:00:00Z' });
const checkIn = (id: string, visibility: 'Public' | 'Private' = 'Public'): CheckInDto => ({
  id, kind: 'Shop', username: 'Публичный автор', author: { ...address, slug: 'author', canonicalPath: '/users/author' },
  shop: address, shopName: 'Кофейня', text: visibility === 'Public' ? 'Публичное впечатление о кофе' : 'Личная заметка владельца аккаунта',
  rating: { coffee: 5, service: 4, place: 5 }, photos: [], helpfulCount: 2, isHelpfulByCurrentUser: false, rejectionReason: null,
  visibility, moderationState: visibility === 'Public' ? 'Approved' : 'NotSubmitted',
  createdAtUtc: '2026-12-03T10:00:00Z', visitedAt: '2026-12-03T10:00:00Z', contentRevision: 1,
} as CheckInDto);
const baseShop: DetailedCoffeeShop = {
  id: 'public-cafe', cityId: 'minsk', publicAddress: address, name: 'Публичная кофейня',
  description: 'Уютное место для утреннего кофе.', photos: [photo('/first.jpg', 1), photo('/second.jpg', 2)],
  rating: 4.7, checkInCount: 24, isOpen: true, isNew: true, priceRange: 'Moderate', type: 'Specialty',
  location: { address: 'Минск, Солнечная, 12', latitude: 53.9, longitude: 27.56 },
  roasters: [{ id: 'roaster', name: 'Обжарщик' }], beans: [{ id: 'bean', name: 'Эфиопия' }],
  equipments: [{ id: 'machine', name: 'La Marzocco', brand: '', model: '', category: 0 }],
  brewMethods: [{ id: 'v60', name: 'V60' }], tags: [{ id: 'wifi', slug: 'wifi', name: 'Wi-Fi', sortOrder: 1 }],
  schedules: [{ dayOfWeek: 4, openTime: '05:00', closeTime: '19:00' }],
  shopContact: { phone: '+375 29 123-45-67', website: 'https://example.com', email: 'coffee@example.com', instagram: '@public_cafe' },
  menu: { currency: 'BYN', parseStatus: 'Ready', updatedAtUtc: '2026-12-01T10:00:00Z', items: [{ slug: 'cappuccino', nameRu: 'Капучино', nameEn: 'Cappuccino', category: 'Espresso', availability: 'Present', price: 8, currency: 'BYN', volumeMl: 250, source: 'Manual' }], photos: [] },
  checkIns: [checkIn('public-visit')], userCheckIns: [checkIn('private-visit', 'Private')],
};

function render(shop: DetailedCoffeeShop | null = baseShop, options: { loading?: boolean; error?: string; queryError?: boolean; path?: string } = {}) {
  jest.mocked(useShopData).mockReturnValue({ shop, isLoading: options.loading ?? false, error: options.error ?? null, reloadShop: jest.fn() });
  jest.mocked(usePublicCheckIns).mockReturnValue({
    data: shop ? { pages: [{ items: shop.checkIns ?? [], nextCursor: null }], pageParams: [undefined] } : undefined,
    isPending: false, isSuccess: !options.queryError, isError: !!options.queryError,
    hasNextPage: false, isFetching: false, isFetchNextPageError: false, fetchNextPage: jest.fn(), refetch: jest.fn(),
  } as unknown as ReturnType<typeof usePublicCheckIns>);
  return renderToStaticMarkup(React.createElement(QueryClientProvider, { client: new QueryClient() },
    React.createElement(MemoryRouter, { initialEntries: [options.path ?? '/coffee-shops/public-cafe'] },
      React.createElement(Routes, {}, React.createElement(Route, { path: '/coffee-shops/:shopId', element: React.createElement(CoffeeShopPage) })))));
}

beforeEach(() => {
  jest.mocked(useDesktopShopLayout).mockReturnValue(false);
  jest.mocked(useQuery).mockReturnValue({ isSuccess: false } as never);
});
afterEach(() => jest.restoreAllMocks());

test('a check-in QR opened without the app names the café and asks to scan again after installing', () => {
  const html = render(baseShop, { path: '/coffee-shops/public-cafe?checkin=1&qr=secret-code' });
  for (const text of ['Отметь кофе в приложении', 'Публичная кофейня', 'Установить coffeepeek', 'отсканируй QR ещё раз']) expect(html).toContain(text);
  expect(html).toContain('href="/coffee-shops/public-cafe"');
  expect(html).not.toContain('secret-code');
  expect(html).not.toMatch(/штамп|скидк|подар|бесплатн|лояльност/i);
  expect(useEntityDetailAnalytics).toHaveBeenLastCalledWith('coffee_shop', undefined);
});

test.each([false, true])('the app offer appears once with its benefit (desktop: %s)', desktop => {
  jest.mocked(useDesktopShopLayout).mockReturnValue(desktop);
  const html = render();
  expect(html.match(/Сохранить в приложении/g)).toHaveLength(1);
  expect(html).toContain('Добавь её в избранное');
});

test('public cafe exposes mobile content and guest actions without account controls or retired links', () => {
  const html = render();
  for (const text of ['Публичная кофейня', 'Новая кофейня', 'Обжарщики', 'Зёрна', 'Оборудование', 'Часы работы', 'Меню', 'Контакты', 'Особенности', 'Публичное впечатление о кофе', '24 чекина']) expect(html).toContain(text);
  expect(html).toContain('href="#shop-check-ins"');
  expect(html).toContain('href="https://www.google.com/maps/dir/?api=1&amp;destination=53.9,27.56"');
  expect(html).toContain('aria-label="Поделиться кофейней"');
  expect(html).toContain('aria-label="Узнать о стоимости капучино"');
  expect(html).toContain('href="tel:+375291234567"');
  expect(html).toContain('href="https://example.com/"');
  expect(html).toContain('href="/users/author"');
  expect(html).toContain('href="/roasters/roaster"');
  expect(html).toContain('href="/map?lat=53.9&amp;lon=27.56&amp;shop=public-cafe"');
  expect(html).toContain('href="/check-ins/public-visit"');
  expect(html).toContain('250 мл');
  for (const text of ['Личная заметка владельца аккаунта', 'Добавить чекин', 'Написать отзыв', 'Редактировать', 'В избранное', 'Пожаловаться', 'Войти', 'Подписаться']) expect(html).not.toContain(text);
  expect(html).not.toMatch(/href="\/(?:profile|login|coffees)(?:\/|\?|")/);
});

test('missing public content stays absent and unknown rating is not rendered as a zero star score', () => {
  const html = render({ ...baseShop, description: undefined, photos: [], rating: 0, checkInCount: 0, checkIns: [], userCheckIns: [],
    isNew: false, priceRange: '', type: undefined, isOpen: null, location: {}, schedules: [],
    roasters: [], beans: [], equipments: [], tags: [], brewMethods: [], shopContact: null, menu: null });
  expect(html).toContain('Пока нет оценок, 0 чекинов');
  expect(html).toContain('Оставь здесь первый чекин');
  for (const title of ['О кофейне', 'Обжарщики', 'Оборудование', 'Часы работы', 'Меню кофейни', 'Контакты кофейни', 'Особенности', 'Новая кофейня', 'Узнать о стоимости']) expect(html).not.toContain(title);
  expect(html).not.toContain('<strong>0.0</strong>');
  expect(html).not.toContain('destination=0,0');
  expect(html).not.toContain('Фотографии кофейни');
});

test.each([1, 2, 3, 4] as const)('public cafe displays the assigned coffee wave %s', coffeeWave => {
  const html = render({ ...baseShop, coffeeWave });
  expect(html).toContain(`class="shop-wave-badge">${coffeeWave}-я волна</span>`);
});

test.each([null, undefined, 0, 5, 2.5, '3'])('public cafe hides unknown or invalid coffee wave %s', coffeeWave => {
  const html = render({ ...baseShop, coffeeWave } as DetailedCoffeeShop);
  expect(html).not.toContain('shop-wave-badge');
  expect(html).toContain('Новая кофейня');
});

test('desktop groups practical information into one sidebar without duplicating public actions', () => {
  jest.mocked(useDesktopShopLayout).mockReturnValue(true);
  const html = render();
  const sidebar = html.match(/<aside\b[\s\S]*?<\/aside>/)?.[0] ?? '';
  for (const text of ['Информация о кофейне', 'Часы работы', 'Контакты', 'Особенности']) expect(sidebar).toContain(text);
  expect(sidebar).not.toContain('Меню кофейни');
  expect(html.match(/class="shop-route-button"/g)).toHaveLength(1);
  expect(html.match(/aria-label="Узнать о стоимости капучино"/g)).toHaveLength(1);
  expect(html.match(/aria-label="Контакты кофейни"/g)).toHaveLength(1);
  expect(html.match(/>Часы работы\.<\/h2>/g)).toHaveLength(1);
  expect(html.indexOf('Меню кофейни')).toBeLessThan(html.indexOf('<aside'));
});

test('gallery counts usable photos and keeps both thumbnail actions keyboard named', () => {
  const html = render({ ...baseShop, photos: [photo(null, 0), photo('/second.jpg', 2), photo('/first.jpg', 1)] });
  expect(html).toContain('aria-label="Открыть фото 1 из 2"');
  expect(html).toContain('aria-label="Открыть фото 2 из 2"');
  expect(html).not.toContain('Открыть фото 3');
  expect(html.indexOf('src="/first.jpg"')).toBeLessThan(html.indexOf('src="/second.jpg"'));
  expect(html).toContain('aria-live="polite"');
  expect(html).toContain('1 / 2');
});

test('long descriptions and feature sets start collapsed and show disclosure controls', () => {
  const html = render({ ...baseShop, description: 'Подробное описание кофейни. '.repeat(30),
    tags: Array.from({ length: 7 }, (_, index) => ({ id: `feature-${index}`, slug: `feature-${index}`, name: `Удобство ${index + 1}`, sortOrder: index })) });
  expect(html).toContain('shop-description-preview');
  expect(html).toContain('Читать дальше');
  expect(html).toContain('Показать все (8)');
  expect(html).toContain('Удобство 4');
  expect(html).not.toContain('Удобство 5');
  expect(html).toContain('aria-expanded="false"');
});

test('shop and feed failures provide retry states instead of a misleading empty review list', () => {
  const failedShop = render(null, { error: 'Кофейня временно недоступна' });
  expect(failedShop).toContain('Кофейня временно недоступна');
  expect(failedShop).toContain('Повторить загрузку');
  expect(failedShop).toContain('На главную');
  const failedFeed = render({ ...baseShop, checkIns: [] }, { queryError: true });
  expect(failedFeed).toContain('Не удалось загрузить публичные чекины.');
  expect(failedFeed).toContain('Повторить загрузку');
  expect(failedFeed).not.toContain('Оставь здесь первый чекин');
});

test('public café shelf shows branch-only packaging without retired product links or pricing', () => {
  jest.mocked(useQuery).mockReturnValue({ isSuccess: true, data: { shelfVersion: 'opaque', items: [
    { coffeeSlug: 'guji', coffeeName: 'Гуджи мытая', roasterName: 'Обжарщик Утро', weightGrams: 250 },
  ] } } as never);
  const html = render();
  expect(html).toContain('Зерно на полке');
  expect(html).toContain('Пачки в наличии в этой кофейне');
  expect(html).not.toContain('href="/coffees/guji"');
  expect(html).toContain('Гуджи мытая');
  expect(html).toContain('Обжарщик Утро');
  expect(html).toContain('250 г');
  expect(html).not.toContain('shelfVersion');
  expect(useQuery).toHaveBeenLastCalledWith(expect.objectContaining({ queryKey: ['cafe-coffee-shelf', 'public-cafe'], retry: false }));
});

test.each([
  { isSuccess: true, data: { shelfVersion: 'empty', items: [] } },
  { isSuccess: false, isError: true, error: { status: 404 } },
  { isSuccess: false, isError: true, error: { status: 503 } },
])('optional café shelf does not claim stock when empty, missing, or unavailable', response => {
  jest.mocked(useQuery).mockReturnValue(response as never);
  const html = render();
  expect(html).toContain('Публичная кофейня');
  expect(html).not.toContain('Зерно на полке');
});
