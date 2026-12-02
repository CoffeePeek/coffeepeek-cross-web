// Isolated acceptance fixture. Every request is handled with synthetic data; no production API is contacted.
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from '../../src/components/layout/AppLayout';
import { PublishedShopsPage } from '../../src/pages/PublishedShopsPage';
import { ShopsModerationPage } from '../../src/pages/ShopsModerationPage';
import { ThemeProvider } from '../../src/contexts/ThemeContext';
import { UserProvider } from '../../src/contexts/UserContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import { TokenManager } from '../../src/api/core/httpClient';
import { LOGGED_OUT_KEY } from '../../src/api/core/interceptors';
import '../../src/index.css';

const params = new URLSearchParams(location.search);
const uuid = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const option = (number: number, name: string) => ({ id: uuid(number), name });
const catalogs = {
  cities: [option(1, 'Минск'), option(2, 'Гродно')],
  equipments: [option(11, 'La Marzocco'), option(12, 'Victoria Arduino'), option(13, 'Nuova Simonelli')],
  beans: [option(21, 'Эфиопия'), option(22, 'Бразилия')],
  roasters: [option(31, 'Локальный обжарщик'), option(32, 'Гостевой обжарщик')],
  brewMethods: [option(41, 'Эспрессо'), option(42, 'Фильтр')],
  tags: [option(51, 'Wi-Fi'), option(52, 'Тихое место')].map((item, index) => ({ ...item, slug: index ? 'quiet' : 'wifi', isActive: true })),
};
const names = ['Ясень', 'Бук', 'Акация', 'Кедр', 'Дуб', 'Ель', 'Берёза', 'Липа', 'Сосна', 'Ива'];
const types = ['Specialty', 'CoffeeBar', 'Cafe'];
const prices = ['Cheap', 'Moderate', 'Expensive'];
const statuses = ['Active', 'TemporarilyClosed', 'PermanentlyClosed'];
const moderationStatuses = ['Pending', 'Approved', 'Rejected'];
const now = Date.now();
const shops = Array.from({ length: 60 }, (_, index) => ({
  id: uuid(1000 + index), name: `${names[index % names.length]} ${String(index + 1).padStart(2, '0')}`,
  cityId: catalogs.cities[index % 2].id, address: `${index % 2 ? 'Гродно' : 'Минск'}, Кофейная улица, ${index + 1}`,
  description: `Спокойное место для кофе. Заявка №${index + 1}.`,
  type: types[Math.floor(index / 2) % 3], priceRange: prices[index % 3],
  status: statuses[Math.floor(index / 5) % 3], moderationStatus: moderationStatuses[index % 3],
  dataCompletenessScore: 10 + index * 17 % 90,
  // The published manual marker intentionally includes old shops and excludes some recent ones.
  createdAtUtc: new Date(now - index * 86_400_000).toISOString(), isNew: index % 4 === 0,
  isOpen: index % 4 < 2, hasPhotos: index % 3 !== 0,
  isHidden: index % 7 === 0, importedFromFile: index % 5 === 0,
  favoritesOnly: index % 4 === 0, visitedOnly: index % 3 === 0, rating: 2.5 + index % 11 / 5,
  latitude: index % 9 === 0 ? null : index % 2 ? 53.67 + index * 0.001 : 53.9 + index * 0.001,
  longitude: index % 9 === 0 ? null : index % 2 ? 23.82 + index * 0.001 : 27.56 + index * 0.001,
  equipmentIds: [catalogs.equipments[index % 3].id], beanIds: [catalogs.beans[index % 2].id],
  roasterIds: [catalogs.roasters[Math.floor(index / 2) % 2].id], brewMethodIds: [catalogs.brewMethods[Math.floor(index / 3) % 2].id],
  tagIds: index % 3 === 0 ? catalogs.tags.map(item => item.id) : [catalogs.tags[index % 2].id],
}));
type Shop = typeof shops[number];

const normalize = (value: string) => value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
const distance = (shop: Shop, latitude: number, longitude: number) => {
  if (shop.latitude === null || shop.longitude === null) return null;
  const radians = Math.PI / 180;
  const a = Math.sin((shop.latitude - latitude) * radians / 2) ** 2
    + Math.cos(latitude * radians) * Math.cos(shop.latitude * radians) * Math.sin((shop.longitude - longitude) * radians / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)));
};
const json = (data: unknown, headers?: HeadersInit) => Response.json({ success: true, isSuccess: true, data }, { headers });
const emptyPage = { items: [], moderationShops: [], totalCount: 0, totalItems: 0, totalPages: 0, currentPage: 1, pageSize: 1 };

function search(url: URL, moderation: boolean) {
  const query = url.searchParams;
  const origin = query.has('latitude') && query.has('longitude') ? { latitude: Number(query.get('latitude')), longitude: Number(query.get('longitude')) } : null;
  if ((query.get('sortBy') === 'distance' || query.has('radiusKm')) && !origin) {
    return Response.json({ isSuccess: false, message: 'Укажите координаты для поиска по расстоянию.' }, { status: 400 });
  }
  let matches = [...shops];
  const text = normalize(query.get('search') || '');
  if (text) matches = matches.filter(shop => normalize(shop.name).includes(text) || normalize(shop.address).includes(text));
  if (query.has('cityId')) matches = matches.filter(shop => shop.cityId === query.get('cityId'));
  if (query.has('type')) matches = matches.filter(shop => shop.type === query.get('type'));
  if (query.has('priceRange')) matches = matches.filter(shop => shop.priceRange === query.get('priceRange'));
  if (query.has('status')) matches = matches.filter(shop => (moderation ? shop.moderationStatus : shop.status) === query.get('status'));
  if (query.has('isNew')) matches = matches.filter(shop => {
    const isNew = moderation ? new Date(shop.createdAtUtc).getTime() >= now - 30 * 86_400_000 : shop.isNew;
    return isNew === (query.get('isNew') === 'true');
  });
  for (const key of ['isOpen', 'hasPhotos', ...(!moderation ? ['isHidden', 'importedFromFile'] : [])] as const) {
    if (query.has(key)) matches = matches.filter(shop => shop[key as 'isOpen'] === (query.get(key) === 'true'));
  }
  if (!moderation) {
    if (query.get('favoritesOnly') === 'true') matches = matches.filter(shop => shop.favoritesOnly);
    if (query.get('visitedOnly') === 'true') matches = matches.filter(shop => shop.visitedOnly);
    if (query.has('minRating')) matches = matches.filter(shop => shop.rating >= Number(query.get('minRating')));
  }
  if (query.has('minCompleteness')) matches = matches.filter(shop => shop.dataCompletenessScore >= Number(query.get('minCompleteness')));
  for (const key of ['equipmentIds', 'beanIds', 'roasterIds', 'brewMethodIds', ...(!moderation ? ['tagIds'] : [])] as const) {
    const ids = query.getAll(key);
    if (ids.length) matches = matches.filter(shop => key === 'tagIds'
      ? ids.every(id => shop.tagIds.includes(id))
      : ids.some(id => shop[key as 'equipmentIds'].includes(id)));
  }
  if (origin && query.has('radiusKm')) matches = matches.filter(shop => {
    const meters = distance(shop, origin.latitude, origin.longitude);
    return meters !== null && meters <= Number(query.get('radiusKm')) * 1000;
  });
  const sortBy = query.get('sortBy') || 'createdAtUtc';
  const direction = query.get('sortDirection') === 'asc' ? 1 : -1;
  const sortValue = (shop: Shop) => {
    if (sortBy === 'distance') return origin ? distance(shop, origin.latitude, origin.longitude) : null;
    if (sortBy === 'coffeeFocus') return types.indexOf(shop.type);
    if (sortBy === 'status') return moderation ? moderationStatuses.indexOf(shop.moderationStatus) : statuses.indexOf(shop.status);
    return shop[sortBy as keyof Shop] ?? '';
  };
  matches.sort((left, right) => {
    const a = sortValue(left), b = sortValue(right);
    if (sortBy === 'distance') { if (a === null) return b === null ? left.id.localeCompare(right.id) : 1; if (b === null) return -1; }
    const compared = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'ru');
    return compared * direction || left.id.localeCompare(right.id);
  });
  const page = Math.max(1, Number(query.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.get('pageSize')) || 20));
  const totalItems = matches.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const items = matches.slice((page - 1) * pageSize, page * pageSize).map(shop => {
    const photos = shop.hasPhotos ? [{ id: uuid(5000), fileName: 'cafe.png', storageKey: 'fixture/cafe', fullUrl: '/logo/logo.png', contentType: 'image/png', sortIndex: 0, sizeBytes: 123 }] : [];
    const common = { ...shop, userId: uuid(900), coffeeBeanIds: shop.beanIds, coffeeFocus: shop.type,
      shopPhotos: photos, photos, schedules: [], shopContact: null, menu: null };
    return moderation ? common : { ...common, location: { cityId: shop.cityId, address: shop.address, latitude: shop.latitude, longitude: shop.longitude },
      importedFromFileAt: shop.importedFromFile ? shop.createdAtUtc : null };
  });
  const headers = params.has('bodyOnly') ? undefined : {
    'X-Total-Count': String(totalItems), 'X-Total-Pages': String(totalPages), 'X-Current-Page': String(page), 'X-Page-Size': String(pageSize),
  };
  return json({ ...(moderation ? { moderationShops: items } : { items }), totalItems, totalPages, currentPage: page, pageSize }, headers);
}

const accessToken = `e30.${btoa(JSON.stringify({ sub: uuid(900), email: 'search-preview@example.test', roles: ['Admin'], exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`;
let loggedOut = false;
const requests: { method: string; path: string; query: string }[] = [];
window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '').toLowerCase();
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  requests.push({ method, path, query: url.search });
  const output = document.querySelector('[data-testid="fixture-requests"]');
  if (output) output.textContent = JSON.stringify(requests);
  if (path === '/api/tokens') {
    if (method === 'DELETE') { loggedOut = true; return new Response(null, { status: 204 }); }
    return loggedOut ? Response.json({ message: 'Unauthorized' }, { status: 401 }) : json({ accessToken });
  }
  if (method !== 'GET') return Response.json({ message: 'В локальном предпросмотре сохранение отключено.' }, { status: 405 });
  if (path === '/api/admin/shops' || path === '/api/moderationshops') {
    if (params.has('apiError')) return Response.json({ message: 'Тестовая ошибка сервера.' }, { status: 503 });
    return search(url, path === '/api/moderationshops');
  }
  const catalogPaths: Record<string, unknown> = {
    '/api/admin/cities': catalogs.cities, '/api/admin/equipments': catalogs.equipments,
    '/api/admin/beans': catalogs.beans, '/api/admin/roasters': catalogs.roasters,
    '/api/admin/brew-methods': catalogs.brewMethods, '/api/admin/shop-tags': catalogs.tags,
  };
  if (path in catalogPaths) return json(catalogPaths[path]);
  return json({ ...emptyPage, pending: 0, pendingDuplicates: 0 });
};

localStorage.removeItem(LOGGED_OUT_KEY);
TokenManager.clearTokens();
if (params.get('theme') === 'dark' || params.get('theme') === 'light') localStorage.setItem('admin_theme', params.get('theme')!);
const requestedRoute = params.get('route') || '/published-shops';
const route = new URL(requestedRoute.startsWith('/') && !requestedRoute.startsWith('//') ? requestedRoute : '/published-shops', 'https://fixture.test');
for (const [key, value] of params) if (!['route', 'theme', 'bodyOnly', 'apiError'].includes(key)) route.searchParams.append(key, value);
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

function FixtureOutput() {
  const location = useLocation();
  return <><output hidden data-testid="fixture-route">{location.pathname}{location.search}</output><output hidden data-testid="fixture-requests">{JSON.stringify(requests)}</output></>;
}
function Placeholder() { return <p>Локальный предпросмотр: откройте «Кофейни» или «Заявки кофеен».</p>; }

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><ThemeProvider><UserProvider><ToastProvider>
    <MemoryRouter initialEntries={[route.pathname + route.search]}><Routes>
      <Route element={<><FixtureOutput /><AppLayout /></>}>
        <Route path="/published-shops" element={<PublishedShopsPage />} />
        <Route path="/shops" element={<ShopsModerationPage />} />
        <Route path="*" element={<Placeholder />} />
      </Route>
    </Routes></MemoryRouter>
  </ToastProvider></UserProvider></ThemeProvider></QueryClientProvider>,
);
