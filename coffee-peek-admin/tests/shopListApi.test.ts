jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {
  ADMIN: { SHOPS: '/api/admin/shops' }, MODERATION: { SHOPS: '/api/ModerationShops' },
} }));

import { httpClient } from '../src/api/core/httpClient';
import { createPublishedShop, getModerationShops, getPublishedShops } from '../src/api/admin';

beforeEach(() => jest.clearAllMocks());

test('published list forwards filters and global completeness sorting, preserving server order and body totals', async () => {
  jest.mocked(httpClient.get).mockResolvedValueOnce({ data: {
    items: [{ id: 'z', name: 'Z', dataCompletenessScore: 90 }, { id: 'a', name: 'A', dataCompletenessScore: 80 }],
    totalItems: 43, totalPages: 3, currentPage: 2, pageSize: 20,
  } } as never);
  const signal = new AbortController().signal;
  const filters = { page: 2, pageSize: 20, search: 'coffee', cityId: 'city', tagIds: ['tag-a', 'tag-b'],
    isHidden: false, isOpen: true, minRating: 4, minCompleteness: 70, latitude: 0, longitude: 0, radiusKm: 3,
    sortBy: 'dataCompletenessScore' as const, sortDirection: 'desc' as const };
  const result = await getPublishedShops(filters, signal);
  expect(httpClient.get).toHaveBeenCalledWith('/api/admin/shops', expect.objectContaining({ params: expect.objectContaining(filters), signal, cache: 'no-store' }));
  expect(result.data).toMatchObject({ totalCount: 43, totalPages: 3, page: 2, pageSize: 20 });
  expect(result.data.items.map(shop => shop.id)).toEqual(['z', 'a']);
});

test('moderation list forwards global sorting and catalogs, keeping filtered totals and created dates', async () => {
  jest.mocked(httpClient.get).mockResolvedValueOnce({ data: {
    moderationShops: [{ id: 'z', name: 'Z', moderationStatus: 'Pending', createdAtUtc: '2026-12-01T10:00:00Z' },
      { id: 'a', name: 'A', moderationStatus: 'Pending', createdAtUtc: '2026-11-30T10:00:00Z' }],
    totalItems: 32, totalPages: 3, currentPage: 2, pageSize: 15,
  } } as never);
  const signal = new AbortController().signal;
  const filters = { page: 2, pageSize: 15, status: 'Pending' as const, cityId: 'city', type: 'Specialty' as const,
    priceRange: 'Cheap' as const, equipmentIds: ['equipment'], beanIds: ['bean'], roasterIds: ['roaster'],
    brewMethodIds: ['brew'], hasPhotos: false, isNew: true, minCompleteness: 30,
    sortBy: 'createdAtUtc' as const, sortDirection: 'desc' as const };
  const result = await getModerationShops(filters, signal);
  expect(httpClient.get).toHaveBeenCalledWith('/api/ModerationShops', { params: filters, signal, cache: 'no-store' });
  expect(result.data).toMatchObject({ totalCount: 32, totalPages: 3, page: 2, pageSize: 15 });
  expect(result.data.items.map(shop => shop.id)).toEqual(['z', 'a']);
  expect(result.data.items[0].createdAtUtc).toBe('2026-12-01T10:00:00Z');
});

const creation = {
  name: 'Парк', priceRange: 2, focus: 'coffee_bar' as const, isHidden: true, tagIds: ['tag'],
  location: { cityId: 'city', address: 'Парковая 10', latitude: 0, longitude: 0 },
};

test('manual creation sends one admin request without template hours or edit-only keys', async () => {
  jest.mocked(httpClient.post).mockResolvedValueOnce({ data: { id: 'created', isHidden: true } } as never);
  const { data } = await createPublishedShop(creation);
  expect(data).toMatchObject({ id: 'created', isHidden: true });
  expect(httpClient.post).toHaveBeenCalledTimes(1);
  expect(httpClient.post).toHaveBeenCalledWith('/api/admin/shops', {
    name: 'Парк', type: 2, priceRange: 'Moderate', isHidden: true, tagIds: ['tag'], location: creation.location,
  });
});

test.each([null, 1, 2, 3, 4] as const)('manual creation preserves coffeeWave %s', async coffeeWave => {
  jest.mocked(httpClient.post).mockResolvedValueOnce({ data: { id: 'created', coffeeWave } } as never);
  const { data } = await createPublishedShop({ ...creation, coffeeWave });
  expect(httpClient.post).toHaveBeenCalledWith('/api/admin/shops', expect.objectContaining({ coffeeWave }));
  expect(data.coffeeWave).toBe(coffeeWave);
});

test('missing ID never opens an empty edit route or retries creation', async () => {
  jest.mocked(httpClient.post).mockResolvedValueOnce({ data: {} } as never);
  await expect(createPublishedShop(creation)).rejects.toThrow('ID');
  expect(httpClient.post).toHaveBeenCalledTimes(1);
});
