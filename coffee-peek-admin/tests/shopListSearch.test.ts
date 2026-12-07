import { emptyShopListFilters } from '../src/types/shopListFilters';
import { readShopListFilters, writeShopListFilters, shopListApiFilters, shopListPage, shopListSort, shopListDirection } from '../src/utils/shopListSearch';
import { moderationShopSortKeys, publishedShopSortKeys } from '../src/api/shopListFilters';

test('filter URLs preserve repeated catalog IDs, false choices and zero-valued coordinates and ratings', () => {
  const input = new URLSearchParams('search=coffee&status=Active&page=4&equipmentIds=b&equipmentIds=a&equipmentIds=a&isOpen=false&minRating=0&latitude=0&longitude=0&radiusKm=3&favoritesOnly=true');
  const filters = readShopListFilters(input, 'published');
  expect(filters.equipmentIds).toEqual(['a', 'b']);
  expect(shopListApiFilters(filters, 'published')).toMatchObject({
    status: 'Active', equipmentIds: ['a', 'b'], isOpen: false, minRating: 0, latitude: 0, longitude: 0, radiusKm: 3, favoritesOnly: true,
  });
  const output = writeShopListFilters(input, filters, 'published');
  expect(output.getAll('equipmentIds')).toEqual(['a', 'b']);
  expect(output.get('search')).toBe('coffee');
  expect(output.get('status')).toBe('Active');
  expect(output.has('page')).toBe(false);
  expect(output.get('isOpen')).toBe('false');
  expect(output.get('minRating')).toBe('0');
});

test('moderation filters never forward published-only fields from a copied URL', () => {
  const params = new URLSearchParams('cityId=city&tagIds=tag&minRating=4&favoritesOnly=true&visitedOnly=true&isHidden=true&importedFromFile=true&priceRange=Cheap&type=Specialty');
  const filters = readShopListFilters(params, 'moderation');
  const request = shopListApiFilters(filters, 'moderation');
  expect(request).toMatchObject({ cityId: 'city', type: 'Specialty', priceRange: 'Cheap' });
  for (const key of ['tagIds', 'minRating', 'favoritesOnly', 'visitedOnly', 'isHidden', 'importedFromFile']) {
    expect(request).not.toHaveProperty(key);
    expect(writeShopListFilters(params, filters, 'moderation').has(key)).toBe(false);
  }
});

test('reset preserves search and status but clears every additional filter and invalidates distance sorting', () => {
  const params = new URLSearchParams('search=street&status=Pending&page=3&cityId=city&isNew=true&latitude=53.9&longitude=27.56&sort=distance&dir=asc');
  const reset = writeShopListFilters(params, emptyShopListFilters, 'moderation');
  expect(Object.fromEntries(reset)).toEqual({ search: 'street', status: 'Pending', sort: 'createdAtUtc', direction: 'desc' });
});

test('published advanced reset preserves the quick type and search while clearing working status', () => {
  const params = new URLSearchParams('search=street&type=CoffeeBar&status=PermanentlyClosed&page=3&cityId=city&sort=name&direction=asc');
  const reset = writeShopListFilters(params, { ...emptyShopListFilters, type: 'CoffeeBar' }, 'published');
  expect(Object.fromEntries(reset)).toEqual({ search: 'street', type: 'CoffeeBar', sort: 'name', direction: 'asc' });
});

test('working statuses belong only to published advanced filters and do not replace moderation tabs', () => {
  const params = new URLSearchParams('status=Pending&type=Cafe');
  const filters = readShopListFilters(params, 'moderation');
  expect(filters.status).toBe('');
  expect(shopListApiFilters(filters, 'moderation')).not.toHaveProperty('status');
  expect(writeShopListFilters(params, { ...filters, status: 'Active' }, 'moderation').get('status')).toBe('Pending');
  expect(readShopListFilters(new URLSearchParams('status=PermanentlyClosed'), 'published').status).toBe('PermanentlyClosed');
  expect(readShopListFilters(new URLSearchParams('status=Pending'), 'published').status).toBe('');
});

test.each([
  { latitude: '91', longitude: '0' }, { latitude: '0' }, { radiusKm: '5' },
  { radiusKm: '0', latitude: '0', longitude: '0' }, { minRating: '5.1' },
  { minCompleteness: '10.5' }, { longitude: 'not-a-number' },
])('invalid URL filter values cannot issue a misleading unfiltered query: %j', invalid => {
  expect(() => shopListApiFilters({ ...emptyShopListFilters, ...invalid }, 'published')).toThrow();
});

test('sorting and paging recognize legacy URLs and whitelist server sort keys', () => {
  expect(shopListDirection(new URLSearchParams('dir=asc'))).toBe('asc');
  expect(shopListSort(new URLSearchParams('sort=dataCompletenessScore'), publishedShopSortKeys, 'createdAtUtc')).toBe('dataCompletenessScore');
  expect(shopListSort(new URLSearchParams('sort=rating'), moderationShopSortKeys, 'createdAtUtc')).toBe('createdAtUtc');
  for (const page of ['0', '-1', 'Infinity', '1.5', 'oops']) expect(shopListPage(new URLSearchParams({ page }))).toBe(1);
  expect(shopListPage(new URLSearchParams('page=3'))).toBe(3);
});

test.each(['published', 'moderation'] as const)('%s wave filters round-trip through URLs, reach the server as numbers, and clear on reset', mode => {
  const params = new URLSearchParams('coffeeWave=3&page=2&search=coffee');
  const value = readShopListFilters(params, mode);
  expect(value.coffeeWave).toBe('3');
  const request = mode === 'published' ? shopListApiFilters(value, mode) : shopListApiFilters(value, mode);
  expect(request.coffeeWave).toBe(3);
  const output = writeShopListFilters(params, value, mode);
  expect(output.get('coffeeWave')).toBe('3');
  expect(output.has('page')).toBe(false);
  expect(writeShopListFilters(params, emptyShopListFilters, mode).has('coffeeWave')).toBe(false);
});

test.each(['0', '5', '2.5', 'Specialty'])('invalid wave URL value %s blocks a misleading unfiltered query', coffeeWave => {
  const value = readShopListFilters(new URLSearchParams({ coffeeWave }), 'published');
  expect(() => shopListApiFilters(value, 'published')).toThrow();
});
