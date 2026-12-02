jest.mock('../src/api/admin', () => ({ getPublishedShops: jest.fn(), getModerationShops: jest.fn(), setPublishedShopVisibility: jest.fn(), approveShop: jest.fn(), rejectShop: jest.fn() }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/hooks/useCatalogs', () => ({ useCatalogs: () => ({ data: {
  cities: [{ id: 'city-one', name: 'Минск' }, { id: 'city-two', name: 'Гродно' }],
  equipments: [{ id: 'equipment', name: 'La Marzocco' }], beans: [], roasters: [], brewMethods: [],
}, isLoading: false, isError: false }) }));
jest.mock('../src/api/catalogs', () => ({ getShopTags: jest.fn(async () => ({ data: [] })) }));
jest.mock('@/src/components/ui/Input', () => require('../src/components/ui/Input'), { virtual: true });
jest.mock('@/src/components/ui/DataTable', () => require('../src/components/ui/DataTable'), { virtual: true });

import { act, createElement, type ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';
import { getPublishedShops, getModerationShops } from '../src/api/admin';

const published = [{ id: 'z', name: 'Ясень', status: 'Active', createdAtUtc: '2026-01-02T00:00:00Z', dataCompletenessScore: 90, photos: [] },
  { id: 'a', name: 'Акация', status: 'Active', createdAtUtc: '2026-01-01T00:00:00Z', dataCompletenessScore: 10, photos: [] }];
const moderation = published.map(shop => ({ ...shop, status: 'Pending', address: shop.name, description: shop.name, photos: [] }));
const page = (items: unknown[], current = 1) => ({ data: { items, totalCount: 60, totalPages: 3, page: current, pageSize: 20 } });
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getPublishedShops).mockImplementation(async params => page(published, params?.page) as never);
  jest.mocked(getModerationShops).mockImplementation(async params => page(moderation, params?.page) as never);
});

async function mount(route: string, kind: 'published' | 'moderation') {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = require('react-dom/client');
  const { MemoryRouter, useLocation } = require('react-router-dom');
  const Page = kind === 'published' ? require('../src/pages/PublishedShopsPage').PublishedShopsPage : require('../src/pages/ShopsModerationPage').ShopsModerationPage;
  function CurrentLocation() { const location = useLocation(); return createElement('output', { 'data-testid': 'route' }, location.pathname + location.search); }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(createElement(QueryClientProvider, { client }, createElement(MemoryRouter, { initialEntries: [route] },
      createElement(Page) as ReactElement, createElement(CurrentLocation))));
    await settle();
  });
  await act(settle);
  return {
    dom, client,
    async close() { await act(async () => root.unmount()); client.clear(); dom.window.close(); },
    async click(element: HTMLElement) { await act(async () => { element.click(); }); await act(settle); },
    async change(element: HTMLInputElement | HTMLSelectElement, value: string) {
      await act(async () => {
        const prototype = element.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
        element.dispatchEvent(new dom.window.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      });
    },
    async openFilters() {
      const details = document.querySelector('details')!;
      await act(async () => { details.open = true; details.dispatchEvent(new dom.window.Event('toggle')); await settle(); });
    },
    async apply() { await act(async () => { document.querySelector('form[aria-label="Фильтры кофеен"]')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); }); await act(settle); },
  };
}

const request = (kind: 'published' | 'moderation') => (kind === 'published' ? jest.mocked(getPublishedShops) : jest.mocked(getModerationShops)).mock.calls.at(-1)?.[0];
const rowNames = (kind: 'published' | 'moderation') => [...document.querySelectorAll('tbody tr')].map(row => row.querySelector(`a[href^="/${kind === 'published' ? 'published-shops' : 'shops'}/"]`)?.textContent).filter(Boolean);

test.each(['published', 'moderation'] as const)('%s preserves the server result order instead of sorting the current page', async kind => {
  const view = await mount(`/${kind === 'published' ? 'published-shops' : 'shops'}?sort=name&direction=asc&page=2`, kind);
  try {
    expect(rowNames(kind)).toEqual(['Ясень', 'Акация']);
    expect(request(kind)).toMatchObject({ page: 2, sortBy: 'name', sortDirection: 'asc' });
    expect(document.body.textContent).not.toContain('сортировка на странице');
  } finally { await view.close(); }
});

test.each([
  ['published', 'Пометка «Новая»', 'Новые за 30 дней'],
  ['moderation', 'Новые за 30 дней', 'Пометка «Новая»'],
] as const)('%s describes the new-shop filter according to its server meaning', async (kind, label, otherLabel) => {
  const view = await mount(`/${kind === 'published' ? 'published-shops' : 'shops'}`, kind);
  try {
    await view.openFilters();
    const field = document.querySelector<HTMLSelectElement>('select[name="isNew"]')!;
    expect(field.labels?.[0]?.textContent).toContain(label);
    expect(document.body.textContent).not.toContain(otherLabel);
    await view.change(field, 'true');
    await view.apply();
    expect(request(kind)).toMatchObject({ page: 1, isNew: true });
  } finally { await view.close(); }
});

test('sorting and paging preserve restrictions while sort changes reset the page', async () => {
  const view = await mount('/published-shops?page=3&cityId=city-one&type=Specialty&equipmentIds=equipment&sort=name&direction=asc', 'published');
  try {
    expect(request('published')).toMatchObject({ page: 3, cityId: 'city-one', type: 'Specialty', equipmentIds: ['equipment'], sortBy: 'name', sortDirection: 'asc' });
    await view.click(document.querySelector<HTMLButtonElement>('[aria-label="Сортировать: Заполненность"]')!);
    expect(request('published')).toMatchObject({ page: 1, cityId: 'city-one', equipmentIds: ['equipment'], sortBy: 'dataCompletenessScore', sortDirection: 'asc' });
    await view.click(document.querySelector<HTMLButtonElement>('[aria-label="Следующая страница"]')!);
    expect(request('published')).toMatchObject({ page: 2, cityId: 'city-one', equipmentIds: ['equipment'], sortBy: 'dataCompletenessScore', sortDirection: 'asc' });
    const queries = view.client.getQueryCache().getAll().filter(query => query.queryKey[1] === 'published-shops');
    expect(queries).toHaveLength(3);
    expect(rowNames('published')).toEqual(['Ясень', 'Акация']);
  } finally { await view.close(); }
});

test('applying and resetting form filters updates the server criteria and resets pagination', async () => {
  const view = await mount('/published-shops?page=2&status=Active&search=кофе&cityId=city-one&sort=name&direction=asc', 'published');
  try {
    await view.openFilters();
    await view.change(document.querySelector<HTMLSelectElement>('select[name="cityId"]')!, 'city-two');
    await view.change(document.querySelector<HTMLInputElement>('input[name="minCompleteness"]')!, '50');
    await view.apply();
    expect(request('published')).toMatchObject({ page: 1, cityId: 'city-two', minCompleteness: 50, status: 'Active', search: 'кофе', sortBy: 'name', sortDirection: 'asc' });
    await view.click(document.querySelector<HTMLButtonElement>('[aria-label="Следующая страница"]')!);
    expect(request('published')).toMatchObject({ page: 2, cityId: 'city-two', minCompleteness: 50 });
    await view.click([...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Сбросить фильтры')!);
    expect(request('published')).toMatchObject({ page: 1, status: 'Active', search: 'кофе', sortBy: 'name', sortDirection: 'asc' });
    expect(request('published')?.cityId).toBeUndefined();
    expect(request('published')?.minCompleteness).toBeUndefined();
  } finally { await view.close(); }
});

test('incomplete location restrictions show a form error without issuing a new search', async () => {
  const view = await mount('/shops?page=2', 'moderation');
  try {
    await view.openFilters();
    const calls = jest.mocked(getModerationShops).mock.calls.length;
    await view.change(document.querySelector<HTMLInputElement>('input[name="radiusKm"]')!, '3');
    await view.apply();
    expect(jest.mocked(getModerationShops)).toHaveBeenCalledTimes(calls);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('широту и долготу');
    await view.change(document.querySelector<HTMLInputElement>('input[name="latitude"]')!, '53.9');
    await view.change(document.querySelector<HTMLInputElement>('input[name="longitude"]')!, '27.56');
    await view.apply();
    expect(request('moderation')).toMatchObject({ page: 1, latitude: 53.9, longitude: 27.56, radiusKm: 3 });
  } finally { await view.close(); }
});
