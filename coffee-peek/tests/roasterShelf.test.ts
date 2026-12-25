jest.mock('../src/utils/logger', () => ({ logger: { warn: jest.fn(), log: jest.fn(), error: jest.fn() } }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn() } }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {
  ROASTERS: { BY_SLUG: (slug: string) => `/api/roasters/${encodeURIComponent(slug)}` },
} }));

import { httpClient } from '../src/api/core/httpClient';
import { getRoasterBySlug, getRoasterCoffeeShelfPage, type RoasterCoffeeShelfWindow, type RoasterShelfBag } from '../src/api/coffeeshop';
import { appendShelf, shelfChanged, shelfPrice, startShelf } from '../src/components/shelf/roasterShelfState';

const bag = (id: number): RoasterShelfBag => ({
  id: String(id), slug: `bag-${id}`, name: `Coffee ${id}`,
  image: { presentation: 'card' },
});

function windowOf(start: number, limit: number, version: string, total = 31): RoasterCoffeeShelfWindow {
  const count = Math.max(0, Math.min(limit, total - start));
  const next = start + count;
  return { items: Array.from({ length: count }, (_, i) => bag(start + i)),
    previewItems: Array.from({ length: Math.min(3, total - next) }, (_, i) => bag(next + i)),
    shelfVersion: version, hasMore: next < total, totalAvailableCount: total };
}

test('9 initial bags plus 18 and then 4 preserve server order; preview never advances the loaded cursor', () => {
  const initial = startShelf(windowOf(0, 9, 'v1'));
  expect(initial.items).toHaveLength(9);
  expect(initial.previewItems.map(item => item.id)).toEqual(['9', '10', '11']);
  expect(initial.nextOffset).toBe(9);
  const extended = appendShelf(initial, windowOf(9, 18, 'v1'));
  expect(extended.nextOffset).toBe(27);
  expect(extended.items).toHaveLength(27);
  expect(extended.previewItems[0].id).toBe('27');
  const complete = appendShelf(extended, windowOf(27, 18, 'v1'));
  expect(complete.hasMore).toBe(false);
  expect(complete.items.map(item => Number(item.id))).toEqual(Array.from({ length: 31 }, (_, i) => i));
  expect(complete.previewItems).toEqual([]);
});

test('deduplication keeps the incoming server row count and does not reorder items', () => {
  const page = windowOf(9, 18, 'v1');
  page.items[0] = bag(2);
  const extended = appendShelf(startShelf(windowOf(0, 9, 'v1')), page);
  expect(extended.items).toHaveLength(26);
  expect(extended.nextOffset).toBe(27);
  expect(extended.items.filter(item => item.id === '2')).toEqual([bag(2)]);
});

test('only the version conflict resets pagination to a clean snapshot; no stale bag remains', () => {
  expect(shelfChanged({ status: 409, errorCode: 'coffee_shelf_changed' })).toBe(true);
  expect(shelfChanged({ status: 409, errorCode: 'unrelated' })).toBe(false);
  expect(shelfChanged({ status: 500, errorCode: 'coffee_shelf_changed' })).toBe(false);
  const refreshed = startShelf(windowOf(9, 9, 'v2'));
  expect(refreshed.items[0].id).toBe('9');
  expect(refreshed.nextOffset).toBe(9);
  expect(refreshed.shelfVersion).toBe('v2');
});

test('page GET sends encoded server version, requests 18 and does not cache; detail also bypasses cache', async () => {
  const signal = new AbortController().signal;
  const page = { ...windowOf(9, 18, 'a/b+= v'), offset: 9, limit: 18 };
  jest.mocked(httpClient.get).mockResolvedValue({ isSuccess: true, message: '', data: page });
  await expect(getRoasterCoffeeShelfPage('a b', 9, 'a/b+= v', signal)).resolves.toEqual(page);
  expect(httpClient.get).toHaveBeenLastCalledWith('/api/roasters/a%20b/coffees?offset=9&limit=18&shelfVersion=a%2Fb%2B%3D+v',
    { requiresAuth: false, cache: 'no-store', signal });
  await getRoasterBySlug('a b', signal);
  expect(httpClient.get).toHaveBeenLastCalledWith('/api/roasters/a%20b', { requiresAuth: false, cache: 'no-store', signal });
});

test('price, currency and weight stay on the same backend-selected offer', () => {
  expect(shelfPrice({ ...bag(1), minPrice: 32, currency: 'BYN', weightGrams: 250 })).toBe('от 32 BYN · 250 г');
  expect(shelfPrice({ ...bag(1), minPrice: 7.25, currency: 'EUR', weightGrams: null })).toBe('от 7,25 EUR');
  expect(shelfPrice({ ...bag(1), minPrice: null, currency: 'BYN' })).toBeNull();
  expect(shelfPrice({ ...bag(1), minPrice: 32, currency: null })).toBeNull();
});
