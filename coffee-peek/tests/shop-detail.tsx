// Local acceptance fixture: synthetic public shop/check-ins; all API traffic is stubbed.
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { httpClient } from '../src/api/core/httpClient';
import { setPublicBrowsing } from '../src/api/core/webAccessMode';
import { LOGGED_OUT_KEY } from '../src/api/core/interceptors';
import type { CheckInDto, DetailedCoffeeShop } from '../src/api/coffeeshop';
import { UserProvider } from '../src/contexts/UserContext';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { ToastProvider } from '../src/contexts/ToastContext';
import { AuthenticatedLayout } from '../src/components/layouts/AuthenticatedLayout';
import CoffeeShopPage from '../src/pages/CoffeeShopPage';
import { normalizeCoffeeWave } from '../src/utils/coffeeWave';
import '../index.css';

const params = new URLSearchParams(location.search);
const empty = params.get('empty') === '1';
const long = params.get('long') === '1';
const errors = params.get('errors') === '1';
localStorage.setItem('theme', params.get('theme') === 'light' ? 'light' : 'dark');
localStorage.setItem(LOGGED_OUT_KEY, '1');
setPublicBrowsing(true);
const pictures = ['/images/drinks/cappuccino.jpg', '/images/drinks/espresso.jpg', '/images/drinks/matcha.jpg'];
const photo = (index: number) => ({
  id: `fixture-photo-${index}`, fileName: `fixture-${index}.jpg`, storageKey: `fixture-${index}`, fullUrl: pictures[index % pictures.length], sortIndex: index, contentType: 'image/jpeg', sizeBytes: 0, ownerId: 'fixture', uploadedAt: '2026-12-01T10:00:00Z',
});
const checkIns: CheckInDto[] = Array.from({ length: empty ? 0 : 23 }, (_, index) => ({
  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  kind: 'Shop', username: index % 2 ? 'Алексей' : 'Мария', shopName: 'Кофейня «Тёплый круг»', text: `Публичный чекин ${index + 1}. Уютное место для утреннего кофе: мягкий капучино, внимательные бариста и много света.`,
  author: { slug: `guest-author-${index}`, canonicalPath: `/users/guest-author-${index}`, revision: 1, isAlias: false },
  shop: { slug: 'fixture-shop', canonicalPath: '/coffee-shops/fixture-shop', revision: 1, isAlias: false },
  rating: { coffee: 5, service: 4, place: 5 }, photos: [], helpfulCount: index % 4, isHelpfulByCurrentUser: false,
  visibility: 'Public', moderationState: 'Approved', contentRevision: 1, rejectionReason: null,
  createdAtUtc: new Date(Date.UTC(2026, 11, 3, 10, 0) - index * 3_600_000).toISOString(),
  visitedAt: new Date(Date.UTC(2026, 11, 3, 10, 0) - index * 3_600_000).toISOString(),
} as CheckInDto));
const shop: DetailedCoffeeShop = {
  coffeeWave: empty ? null : normalizeCoffeeWave(Number(params.get('wave') ?? 3)),
  id: 'fixture-shop', cityId: 'minsk', publicAddress: { slug: 'fixture-shop', canonicalPath: '/coffee-shops/fixture-shop', revision: 1, isAlias: false },
  name: long ? 'Кофейня «Тёплый круг» — место для очень долгих разговоров и замечательного кофе в самом сердце Минска' : 'Кофейня «Тёплый круг»',
  description: empty ? undefined : 'Небольшая кофейня в тихом минском дворике. Готовим спешелти кофе, печём десерты и рады гостям с собаками.\n\nЗдесь можно встретиться с друзьями, спокойно поработать или выбрать зерно домой. Бариста помогут найти новый любимый вкус. '.repeat(long ? 5 : 2),
  photos: empty ? [] : pictures.map((_, index) => photo(index)),
  rating: empty ? 0 : 4.7, checkInCount: checkIns.length, checkIns: checkIns.slice(0, 10), userCheckIns: [],
  isOpen: empty ? null : true, isNew: !empty, priceRange: empty ? '' : 'Moderate', type: empty ? undefined : 'Specialty',
  location: empty ? {} : { address: long ? 'Минск, улица Очень-длинное-название-улицы, дом 123, корпус 45, вход со стороны тихого внутреннего двора' : 'Минск, ул. Солнечная, 12', latitude: 53.903, longitude: 27.565 },
  roasters: empty ? [] : [{ id: 'fixture-roaster', name: 'Зерно и свет', photoUrl: '/images/drinks/espresso.jpg' }],
  beans: empty ? [] : [{ id: 'ethiopia', name: 'Эфиопия Сидамо' }, { id: 'brazil', name: 'Бразилия Серрадо' }],
  equipments: empty ? [] : [{ id: 'machine', name: 'La Marzocco Linea', brand: 'La Marzocco', model: 'Linea', category: 0 }],
  brewMethods: empty ? [] : [{ id: 'v60', name: 'V60' }, { id: 'aeropress', name: 'Аэропресс' }],
  tags: empty ? [] : ['Wi-Fi', 'Можно с собакой', 'Завтраки', 'Летняя терраса', 'Розетки', 'Растительное молоко', 'Десерты'].map((name, index) => ({ id: `tag-${index}`, slug: ['wifi', 'dog-friendly', 'breakfast', 'terrace', 'power-outlets', 'plant-milk', 'desserts'][index], name, sortOrder: index })),
  schedules: empty ? [] : Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, openTime: '05:00', closeTime: '19:00' })),
  shopContact: empty ? null : { phone: '+375 29 123-45-67', email: 'hello@example.com', website: long ? 'https://example.com/coffee/very-long-website-address-with-a-detailed-description' : 'https://example.com', instagram: '@warmcircle_fixture' },
  menu: empty ? null : {
    currency: 'BYN', parseStatus: 'Ready', capturedAtUtc: '2026-12-01T10:00:00Z', updatedAtUtc: '2026-12-03T10:00:00Z',
    photos: pictures.map((_, index) => photo(index)),
    items: [
      { slug: 'espresso', nameRu: 'Эспрессо', nameEn: 'Espresso', category: 'Espresso', availability: 'Present', price: 5.5, currency: 'BYN', volumeMl: 40, source: 'Manual' },
      { slug: 'cappuccino', nameRu: long ? 'Капучино на растительном молоке с очень длинным названием' : 'Капучино', nameEn: 'Cappuccino', category: 'Espresso', availability: 'Present', price: 8, currency: 'BYN', volumeMl: 250, source: 'Manual' },
      { slug: 'v60', nameRu: 'V60', nameEn: 'V60', category: 'Filter', availability: 'Present', price: 9, currency: 'BYN', volumeMl: 300, source: 'Manual' },
    ],
  },
};
let failCheckIns = errors;
const requests: string[] = [];
const success = <T,>(data: T) => ({ success: true, isSuccess: true, message: '', data });
httpClient.get = async (endpoint, config) => {
  config?.signal?.throwIfAborted();
  await new Promise(resolve => setTimeout(resolve, 200));
  if (endpoint.startsWith('/api/CoffeeShops/')) return success(shop) as never;
  if (endpoint === '/api/v1/check-ins') {
    const offset = Number(config?.params?.cursor ?? 0);
    requests.push(`check-ins:${offset}`);
    document.documentElement.dataset.fixtureRequests = requests.join(',');
    if (failCheckIns) { failCheckIns = false; throw new Error('Временная ошибка проверки чекинов'); }
    const pageSize = Number(config?.params?.pageSize ?? 10);
    return success({ items: checkIns.slice(offset, offset + pageSize), nextCursor: offset + pageSize < checkIns.length ? String(offset + pageSize) : null }) as never;
  }
  if (endpoint === '/api/v1/app-downloads') return success({ android: { googlePlay: { available: false }, apk: { available: false } }, ios: { appStore: { available: false } } }) as never;
  throw new Error(`Unexpected fixture request: ${endpoint}`);
};
httpClient.getRaw = async () => ({ isSuccess: true, data: shop }) as never;
// No fixture action can send mutations or reach a service/provider.
globalThis.fetch = async (input, config) => {
  const method = config?.method ?? (input instanceof Request ? input.method : 'GET');
  return new Response(null, { status: method === 'GET' ? 404 : 405 });
};
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: Infinity } } });
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}>
  <MemoryRouter initialEntries={['/coffee-shops/fixture-shop']}><ThemeProvider><ToastProvider><UserProvider>
    <Routes><Route path="/coffee-shops/:shopId" element={<AuthenticatedLayout><CoffeeShopPage /></AuthenticatedLayout>} /><Route path="*" element={<p>Переход по публичной ссылке</p>} /></Routes>
  </UserProvider></ToastProvider></ThemeProvider></MemoryRouter>
</QueryClientProvider>);
