// Isolated editor fixture. Every API request and write uses synthetic, in-memory data.
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppRoutes } from '../../src/routes/AppRoutes';
import { AppLayout } from '../../src/components/layout/AppLayout';
import { PublishedShopEditPage } from '../../src/pages/PublishedShopEditPage';
import { ShopEditPage } from '../../src/pages/ShopEditPage';
import { ThemeProvider } from '../../src/contexts/ThemeContext';
import { UserProvider } from '../../src/contexts/UserContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import { TokenManager } from '../../src/api/core/httpClient';
import { LOGGED_OUT_KEY } from '../../src/api/core/interceptors';
import '../../src/index.css';

const params = new URLSearchParams(location.search);
const uuid = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const shopId = uuid(100);
const sourceId = uuid(200);
const option = (number: number, name: string) => ({ id: uuid(number), name });
const catalogs = {
  cities: [option(1, 'Минск'), option(2, 'Гродно')],
  equipments: [option(11, 'La Marzocco Linea'), option(12, 'Victoria Arduino'), option(13, 'Nuova Simonelli')],
  beans: [option(21, 'Эфиопия'), option(22, 'Бразилия')],
  roasters: [option(31, 'Локальный обжарщик'), option(32, 'Гостевой обжарщик')],
  brewMethods: [option(41, 'Эспрессо'), option(42, 'Фильтр')],
  tags: [option(51, 'Wi-Fi'), option(52, 'Можно с собакой'), option(53, 'Кофе с собой')].map((item, index) => ({
    ...item, slug: ['wifi', 'pet_friendly', 'to_go'][index], sortOrder: index, isActive: true,
  })),
};
const photo = (number: number, fileName: string) => ({
  id: uuid(number), fileName, storageKey: `fixture/${fileName}`, fullUrl: '/logo/logo.png',
  contentType: 'image/png', sortIndex: number - 301, sizeBytes: 123,
});
let shop = {
  id: shopId, name: 'Кофейня у парка', slug: 'coffee-by-the-park',
  description: 'Небольшая кофейня со спешелти зерном, фильтром и завтраками. Тихое место рядом с парком.',
  status: 'Active', coffeeFocus: 'Specialty', priceRange: 'Moderate', isNew: false,
  coffeeWave: 3 as number | null,
  isHidden: false, dataCompletenessScore: 85, ownerUserId: uuid(900), moderationId: sourceId,
  createdAtUtc: '2026-11-25T10:00:00Z', updatedAtUtc: '2026-12-01T10:00:00Z',
  location: { cityId: uuid(1), address: 'Минск, Парковая улица, 10', latitude: 53.9, longitude: 27.56 },
  contacts: { phoneNumber: '+375 29 123-45-67', email: 'coffee@example.test', siteLink: 'https://example.test/coffee', instagramLink: 'https://instagram.com/fixturecoffee' },
  schedules: params.has('noSchedule') ? [] : Array.from({ length: 7 }, (_, index) => ({
    dayOfWeek: index,
    openTime: params.has('preciseSchedule') ? '05:17:00' : index > 4 ? '07:00:00' : '05:00:00',
    closeTime: params.has('preciseSchedule') ? '19:43:00' : '19:00:00', isClosed: false,
  })),
  equipmentIds: [uuid(11)], beanIds: [uuid(21)], roasterIds: [uuid(31)], brewMethodIds: [uuid(41), uuid(42)],
  tagIds: [uuid(51), uuid(52)], tags: catalogs.tags.slice(0, 2), photos: [photo(301, 'interior.png'), photo(302, 'coffee.png'), photo(303, 'terrace.png')],
};
if (params.has('inactiveTags')) {
  catalogs.tags.push({ id: uuid(54), slug: 'alternative_brewing', name: 'Альтернативное заваривание', sortOrder: 4, isActive: false });
  shop.tagIds.push(uuid(54));
}
let source = {
  id: sourceId, name: 'Кофейня у парка', address: 'Минск, Парковая улица, 10', cityId: uuid(1),
  description: 'Исходная заявка от представителя кофейни.', moderationStatus: params.has('moderation') ? 'Pending' : 'Approved',
  coffeeWave: 3 as number | null,
  publishedShopId: shopId, userId: uuid(900), addressIsValidated: true, priceRange: 'Moderate',
  createdAtUtc: '2026-11-20T10:00:00Z', photos: shop.photos, shopPhotos: shop.photos,
  schedules: [], shopContact: null, menu: null,
};
let menu = {
  currency: 'BYN', capturedAtUtc: '2026-12-01T10:00:00Z', updatedAtUtc: '2026-12-01T10:00:00Z',
  parseStatus: 'Ready', suggestedPriceRange: 'Moderate', photos: [] as ReturnType<typeof photo>[],
  items: [
    { slug: 'espresso', nameRu: 'Эспрессо', nameEn: 'Espresso', category: 'Espresso', availability: 'Present', price: 4.5, currency: 'BYN', volumeMl: 30, source: 'Manual' },
    { slug: 'cappuccino', nameRu: 'Капучино', nameEn: 'Cappuccino', category: 'Espresso', availability: 'Present', price: 7, currency: 'BYN', volumeMl: 200, source: 'Parsed' },
    { slug: 'filter', nameRu: 'Фильтр-кофе', nameEn: 'Batch brew', category: 'Filter', availability: 'Present', price: 6, currency: 'BYN', volumeMl: 250, source: 'Manual' },
  ],
};
type FixtureRequest = { method: string; path: string; body: unknown };
const requests: FixtureRequest[] = [];
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
const fixture = {
  requests, failNextSave: false, failMenuGet: params.has('menuError'),
  refetch: () => client.invalidateQueries({ queryKey: ['admin', params.has('moderation') ? 'shop' : 'published-shop', params.has('moderation') ? sourceId : shopId] }),
  refetchMenu: () => client.invalidateQueries({ queryKey: ['admin', 'published-shop-menu', shopId] }),
};
declare global { interface Window { __shopEditorFixture: typeof fixture } }
window.__shopEditorFixture = fixture;
const token = `e30.${btoa(JSON.stringify({ sub: uuid(900), email: 'editor-preview@example.test', roles: [params.has('nonAdmin') ? 'Moderator' : 'Admin'], exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`;
const json = (data: unknown) => Response.json({ success: true, isSuccess: true, data });
const fail = (message: string) => Response.json({ isSuccess: false, message, data: null }, { status: 503 });
const emptyPage = { items: [], moderationShops: [], totalCount: 0, totalItems: 0, totalPages: 0, currentPage: 1, pageSize: 1 };

let privateTestBlobs: Blob[] = [];
window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '').toLowerCase();
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
  requests.push({ method, path, body });
  const output = document.querySelector('[data-testid="fixture-requests"]');
  if (output) output.textContent = JSON.stringify(requests);
  if (path.startsWith('/api/admin/stats/')) return fail('Статистика недоступна в тесте редактора.');
  if (path === '/api/tokens') return json({ accessToken: token });
  const privateBase='/api/photos/private-review/'+shopId+'/test';
  if (params.has('privateReview') && path.startsWith(privateBase)) {
    if (method==='GET' && path===privateBase+'/capability') return json({privateReview:true,maxFileBytes:2097152});
    if (method==='POST' && path===privateBase) {
      if (!(init?.body instanceof FormData) || new Headers(init.headers).get('X-CoffeePeek-Photo-Review')!=='1') return new Response(null,{status:400});
      const parts=init.body.getAll('files');
      if(parts.length!==3 || parts.some(p=>!(p instanceof Blob))) return new Response(null,{status:400});
      // Fixture selection order is 3,1,2. Real service orders by its previously approved digests.
      privateTestBlobs=[parts[1],parts[2],parts[0]] as Blob[]; return json({staged:true});
    }
    const position=Number(path.slice(privateBase.length+1));const blob=privateTestBlobs[position-1];
    if(method==='GET' && blob) return new Response(blob,{headers:{'Content-Type':blob.type,'Cache-Control':'private, no-store'}});
    return new Response(null,{status:404});
  }
  const base = `/api/admin/shops/${shopId}`;
  if (path === '/api/admin/shops' && method === 'POST') {
    if (fixture.failNextSave) {
      fixture.failNextSave = false;
      return Response.json({ isSuccess: false, message: 'Такая кофейня уже есть.', data: null }, { status: 409 });
    }
    shop = { ...shop, ...body, photos: [], schedules: body.schedules ?? [], coffeeFocus: body.type };
    return Response.json({ success: true, isSuccess: true, data: shop }, { status: 201 });
  }
  if (method === 'GET' && path === `${base}/photo-imports`) return json({items: [{
    assetId: uuid(601), source: 'yandex_maps', batchId: uuid(602), position: 1,
    expiresAtUtc: '2027-01-01T00:00:00Z', endedAtUtc: null, endReason: null, displayEligible: false,
  }]});
  if (path === base) {
    if (method === 'GET') return params.has('shopError') ? fail('Тестовая ошибка загрузки.') : json(shop);
    if (method === 'PUT') {
      if (fixture.failNextSave) { fixture.failNextSave = false; return fail('Тестовая ошибка сохранения. Повторите попытку.'); }
      shop = { ...shop, ...body, location: { ...shop.location, ...body.location }, contacts: { ...shop.contacts, ...body.contacts } };
      return json(shop);
    }
  }
  if (path === `${base}/focus` && method === 'PATCH') { shop.coffeeFocus = body.coffeeFocus; return json(shop); }
  if (path === `${base}/visibility` && method === 'PATCH') { shop.isHidden = body.hidden; return json(shop); }
  if (path === `${base}/tags` && method === 'PUT') {
    shop.tagIds = body.tagIds;
    shop.tags = catalogs.tags.filter(tag => body.tagIds.includes(tag.id));
    return json(null);
  }
  if (path === `${base}/photos/order` && method === 'PUT') {
    shop.photos = body.photoIds.map((id: string, index: number) => ({ ...shop.photos.find(photo => photo.id === id)!, sortIndex: index }));
    return json(shop);
  }
  if (path === `${base}/owner` && method === 'PATCH') { shop.ownerUserId = body.ownerUserId; return json({ businessId: shopId, ownerUserId: body.ownerUserId }); }
  if (path === `${base}/menu`) {
    if (method === 'GET' && fixture.failMenuGet) return fail('Тестовая ошибка загрузки меню.');
    if (method === 'PUT') menu = { ...menu, items: menu.items.map(item => ({ ...item, ...body.items.find((next: { slug: string }) => next.slug === item.slug) })) };
    return json({ menu: params.has('emptyMenu') ? null : menu, unmatched: [] });
  }
  if (path === `${base}/menu/photos` && method === 'POST') {
    menu.photos = body.photos.map((item: { fileName: string }, index: number) => ({ ...photo(700 + index, item.fileName), ...item }));
    return json(menu);
  }
  if (path.startsWith(`${base}/menu/`) || path === `${base}/photos`) return json(shop);
  if (path === `/api/moderationshops/${sourceId}`) return json(source);
  if (path === '/api/moderationshops' && method === 'PUT') { source = { ...source, ...body }; return json(source); }
  if (path.startsWith('/api/photos/')) return json((body ?? []).map((item: { fileName: string }, index: number) => ({ photoId: uuid(600 + index), storageKey: `fixture/${item.fileName}`, uploadUrl: `${location.origin}/fixture-upload/${index}` })));
  if (path.startsWith('/fixture-upload/')) return new Response(null, { status: 204 });
  const lookup: Record<string, unknown> = {
    [`/api/admin/users/${uuid(900)}/profile`]: { userName: 'coffee-curator', nickname: 'Автор тестовой заявки', about: 'Делится кофейнями и проверяет их данные.', checkInCount: 12 },
    '/api/admin/cities': catalogs.cities, '/api/admin/equipments': catalogs.equipments,
    '/api/admin/beans': catalogs.beans, '/api/admin/roasters': catalogs.roasters,
    '/api/admin/brew-methods': catalogs.brewMethods, '/api/admin/shop-tags': catalogs.tags,
  };
  if (path in lookup) return params.has('tagsError') && path.endsWith('/shop-tags') ? fail('Теги недоступны.') : json(lookup[path]);
  if (method !== 'GET') return Response.json({ isSuccess: false, message: 'Неизвестная операция локального примера.' }, { status: 405 });
  return json(emptyPage);
};

localStorage.removeItem(LOGGED_OUT_KEY);
TokenManager.clearTokens();
if (params.get('theme') === 'dark' || params.get('theme') === 'light') localStorage.setItem('admin_theme', params.get('theme')!);

function Editor() { return <><output hidden data-testid="fixture-requests">{JSON.stringify(requests)}</output>{params.has('moderation') ? <ShopEditPage id={sourceId} /> : <PublishedShopEditPage id={shopId} />}</>; }

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><ThemeProvider><UserProvider><ToastProvider>
    {params.has('create') ? <MemoryRouter initialEntries={[params.has('nonAdmin') ? '/published-shops/new' : '/published-shops']}><AppRoutes /></MemoryRouter> : <MemoryRouter initialEntries={[`/published-shops/${shopId}`]}><Routes>
      <Route element={<AppLayout />}>
        <Route path="/published-shops/:id" element={<Editor />} />
        <Route path="*" element={<p>Локальный предпросмотр редактора кофейни.</p>} />
      </Route>
    </Routes></MemoryRouter>}
  </ToastProvider></UserProvider></ThemeProvider></QueryClientProvider>,
);
