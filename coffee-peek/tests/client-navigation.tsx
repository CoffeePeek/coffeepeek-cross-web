// Local acceptance fixture. App routes and navigation are real; all API data is synthetic.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppRoutes } from '../src/routes/AppRoutes';
import Footer from '../src/components/Footer';
import WebSessionBoundary from '../src/components/WebSessionBoundary';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { ToastProvider } from '../src/contexts/ToastContext';
import { queryClient } from '../src/lib/queryClient';
import { DEFAULT_CITY, setSelectedCity } from '../src/lib/localCity';
import { TokenManager } from '../src/api/core/httpClient';
import '../index.css';

const fixtureParams = new URLSearchParams(location.search);
if (fixtureParams.get('theme') === 'light' || fixtureParams.get('theme') === 'dark') {
  localStorage.setItem('theme', fixtureParams.get('theme')!);
}
let signedIn = fixtureParams.get('auth') === '1';
const accessToken = `e30.${btoa(JSON.stringify({ sub: 'fixture-account', name: 'preview-user', preferred_username: 'preview-user',
  email: 'preview@example.test', email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`;
if (signedIn) TokenManager.setAccessToken(accessToken);
const address = (section: string, slug: string) => ({ slug, canonicalPath: `/${section}/${slug}`, revision: 1, isAlias: false });
const checkInId = '11111111-1111-1111-1111-111111111111';
const checkIn = {
  id: checkInId, kind: 'Shop', author: address('users', 'preview-user'), shop: address('coffee-shops', 'fixture-shop'),
  username: 'preview-user', shopName: 'Кофейня по ссылке', text: 'Хороший фильтр и спокойное место для утреннего кофе.',
  rating: { coffee: 5, service: 5, place: 4 }, visitedAt: '2026-12-01T10:00:00Z', createdAtUtc: '2026-12-01T10:05:00Z',
  visibility: 'Public', moderationState: 'Approved', contentRevision: 1, rejectionReason: null,
  photos: [], helpfulCount: 0, isHelpfulByCurrentUser: false, drinkSlug: null, customDrinkName: 'Фильтр',
};
const shop = {
  address: address('coffee-shops', 'fixture-shop'), name: 'Кофейня по ссылке', cityId: 'minsk',
  description: 'Небольшая кофейня со свежей выпечкой и фильтр-кофе.', location: { address: 'Минск, улица Кофейная, 1', latitude: 53.9, longitude: 27.56 },
  rating: 4.7, checkInCount: 1, checkIns: [checkIn], photos: [], schedules: [], priceRange: 2,
  tags: [], beans: [], roasters: [], equipments: [], brewMethods: [], shopContact: null, menu: null,
};
const publicProfile = { userName: 'preview-user', nickname: 'preview-user', about: 'Люблю небольшие кофейни и неспешные прогулки.',
  createdAtUtc: '2026-12-01T08:00:00Z', avatarUrl: null, checkInCount: 1, addedShopsCount: 1, addedRoastersCount: 0,
  followersCount: 0, isFollowing: false, isBlockedByViewer: false };
const requests: { method: string; path: string; authorization: boolean; credentials: string }[] = [];
const emptyPage = { items: [], totalItems: 0, totalPages: 0, currentPage: 1, pageSize: 20 };
const roasterAddress = address('roasters', 'fixture-roaster');
const roaster = { address: roasterAddress, name: 'Тестовый обжарщик', about: 'Семь сортов кофе в ассортименте.',
  photos: [], shops: [], tags: [], coffeeShopsCount: 0, coffeeProductsCount: 7, availableCoffeeProducts: 7,
  location: null, contact: null, coffeeCatalogUpdatedAtUtc: null };
const coffees = Array.from({ length: 7 }, (_, index) => ({
  address: address('coffees', `fixture-coffee-${index + 1}`), name: `Тестовый кофе ${index + 1}`,
  roaster: { address: roasterAddress, name: roaster.name, coverPhoto: null },
  productKind: 'roasted_beans', productForm: 'whole_beans',
  classification: { defaultBrewPurposes: [], caffeine: null, roastLevel: null, acidity: null, processing: [], fermentation: [], tasteGroups: [], composition: null },
  countries: [], coverPhoto: null, matchingOffers: [], sortPrice: null,
  createdAtUtc: '2026-12-01T08:00:00Z', catalogCheckedAtUtc: null,
}));
const json = (data: unknown) => Response.json({ isSuccess: true, data });
window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '').toLowerCase();
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  requests.push({ method, path: path + url.search, authorization: new Headers(init?.headers).has('Authorization'), credentials: init?.credentials || 'same-origin' });
  const output = document.querySelector('[data-testid="fixture-requests"]');
  if (output) output.textContent = JSON.stringify(requests);
  if (path === '/api/tokens' && method === 'PUT') return signedIn
    ? json({ accessToken })
    : Response.json({ message: 'Refresh token is required' }, { status: 400 });
  if (path === '/api/tokens' && method === 'DELETE') {
    signedIn = false;
    return new Response(null, { status: 204 });
  }
  if (path === '/api/users/me' && method === 'GET') return signedIn
    ? json({ userName: 'preview-user', email: 'preview@example.test', createdAtUtc: '2026-12-01T08:00:00Z', about: '', avatarUrl: null,
      address: null, checkInCount: 0, addedShopsCount: 0, addedRoastersCount: 0 })
    : Response.json({ message: 'Unauthorized' }, { status: 401 });
  if (path === '/api/v1/favorites' && method === 'GET') return json([]);
  if (path === '/api/coffeeshops/by-slug/fixture-shop' || path === '/api/coffeeshops/fixture-shop') return json(shop);
  if (path === `/api/v1/check-ins/${checkInId}`) return json(checkIn);
  if (path === '/api/v1/check-ins') return json({ items: [checkIn], nextCursor: null });
  if (path === '/api/users/by-slug/preview-user') return Response.json({ isSuccess: true, data: publicProfile, address: address('users', 'preview-user') });
  if (path === '/api/v1/profiles/preview-user/activity') return json({
    year: Number(url.searchParams.get('year')), month: Number(url.searchParams.get('month')), timeZone: 'Europe/Minsk',
    activeDays: 1, totalCheckIns: 1, days: [{ date: `${url.searchParams.get('year')}-${String(url.searchParams.get('month')).padStart(2, '0')}-01`, checkInCount: 1 }],
  });
  if (path === '/api/users/preview-user/followers' || path === '/api/users/preview-user/following') return Response.json({ items: [], totalCount: 0, page: Number(url.searchParams.get('page')) || 1, pageSize: 20 });
  if (path === '/api/catalogs/cities') return json([{ ...address('cities', 'minsk'), name: 'Минск', latitude: 53.9, longitude: 27.56 }]);
  if (path === '/api/v1/coffee-shops/search') return json(emptyPage);
  if (path === '/api/v1/coffees/search') {
    const body = JSON.parse(String(init?.body || '{}'));
    if (!body.filters?.roasters?.includes('fixture-roaster')) return json(emptyPage);
    const page = Number(body.page) || 1;
    return json({ items: coffees.slice((page - 1) * 6, page * 6), totalItems: 7, totalPages: 2, currentPage: page, pageSize: 6 });
  }
  if (path === '/api/roasters/fixture-roaster' || path === '/api/roasters/by-slug/fixture-roaster') return json(roaster);
  if (path === '/api/roasters' || path.startsWith('/api/catalogs/') || path.startsWith('/api/v1/catalogs/')) return json([]);
  if (path === '/api/v1/feed') return json({ items: [], nextCursor: null });
  if (path === '/api/v1/app-downloads') {
    const downloads = fixtureParams.get('downloads');
    if (downloads === 'loading') return new Promise<Response>(() => {});
    if (downloads === 'error') return Response.json({ isSuccess: false, message: 'Временно недоступно' }, { status: 503 });
    const available = downloads === 'all';
    return json({
      android: {
        googlePlay: { available, url: available ? 'https://example.test/coffeepeek/google-play' : null },
        apk: { available, url: available ? 'https://example.test/coffeepeek/app.apk' : null },
      },
      ios: { appStore: { available, url: available ? 'https://example.test/coffeepeek/app-store' : null } },
    });
  }
  if (path === '/api/public/stats') return json({ coffeeShopsCount: 0, usersCount: 0, checkInsCount: 0 });
  const assortmentCoffee = coffees.find(coffee => path === `/api/v1/coffees/${coffee.address.slug}`);
  if (assortmentCoffee) return json({ ...assortmentCoffee, description: 'Карточка кофе остаётся доступной.', tasteDescriptors: [], photos: [], offers: [] });
  if (path === '/api/v1/coffees/fixture-coffee') return json({
    address: address('coffees', 'fixture-coffee'), name: 'Тестовый кофе', description: 'Карточка кофе остаётся доступной.',
    roaster: { address: address('roasters', 'fixture-roaster'), name: 'Тестовый обжарщик', coverPhoto: null },
    productKind: 'roasted_beans', productForm: 'whole_beans',
    classification: { defaultBrewPurposes: [], caffeine: null, roastLevel: null, acidity: null, processing: [], fermentation: [], tasteGroups: [], composition: null },
    countries: [], tasteDescriptors: [], photos: [], offers: [], createdAtUtc: '2026-12-01T08:00:00Z', catalogCheckedAtUtc: null,
  });
  throw new Error(`Unexpected fixture request: ${method} ${path}`);
};
setSelectedCity(DEFAULT_CITY);
queryClient.setDefaultOptions({ queries: { retry: false, refetchOnWindowFocus: false } });
const requestedRoute = fixtureParams.get('route') || '/shops';
const initialRoute = requestedRoute.startsWith('/') && !requestedRoute.startsWith('//') ? requestedRoute : '/shops';

function Content() {
  const route = useLocation();
  return <>
    <output hidden data-testid="fixture-route">{route.pathname}{route.search}</output>
    <output hidden data-testid="fixture-requests">{JSON.stringify(requests)}</output>
    <WebSessionBoundary><AppRoutes /><Footer /></WebSessionBoundary>
  </>;
}
createRoot(document.getElementById('root')!).render(
  <React.StrictMode><QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[initialRoute]}>
    <ThemeProvider><ToastProvider><Content /></ToastProvider></ThemeProvider>
  </MemoryRouter></QueryClientProvider></React.StrictMode>,
);
