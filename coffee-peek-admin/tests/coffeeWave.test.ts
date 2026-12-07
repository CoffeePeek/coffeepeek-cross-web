jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), put: jest.fn() } }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {
  ADMIN: { SHOP_BY_ID: (id: string) => `/api/admin/shops/${id}` },
  MODERATION: { SHOPS: '/api/ModerationShops', SHOP_BY_ID: (id: string) => `/api/ModerationShops/${id}` },
} }));

import { httpClient } from '../src/api/core/httpClient';
import { getPublishedShopById, getModerationShopById, updatePublishedShop, updateCoffeeShop } from '../src/api/admin';
import { parseCoffeeWave } from '../src/constants/coffeeWave';

beforeEach(() => jest.clearAllMocks());

test.each([1, 2, 3, 4, null] as const)('both detail contracts preserve the assigned wave %s', async coffeeWave => {
  jest.mocked(httpClient.get).mockResolvedValue({ data: { id: 'shop', name: 'Coffee', coffeeWave } } as never);
  expect((await getPublishedShopById('shop')).data.coffeeWave).toBe(coffeeWave);
  expect((await getModerationShopById('shop')).data.coffeeWave).toBe(coffeeWave);
});

test('published partial updates omit an unchanged wave, while an explicit null clears it', async () => {
  jest.mocked(httpClient.put).mockResolvedValue({ data: { id: 'shop', coffeeWave: 3 } } as never);
  await updatePublishedShop('shop', { name: 'Renamed' });
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/admin/shops/shop', { name: 'Renamed' });
  await updatePublishedShop('shop', { coffeeWave: null });
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/admin/shops/shop', { coffeeWave: null });
  await updatePublishedShop('shop', { coffeeWave: 2 });
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/admin/shops/shop', { coffeeWave: 2 });
});

test('moderation full updates preserve the stored wave unless explicitly replaced or cleared', async () => {
  const stored = { id: 'shop', name: 'Coffee', coffeeWave: 3, schedules: [], shopPhotos: [] };
  jest.mocked(httpClient.get).mockResolvedValue({ data: stored } as never);
  jest.mocked(httpClient.put).mockResolvedValue({ data: stored } as never);
  await updateCoffeeShop('shop', { name: 'Renamed' });
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/ModerationShops', expect.objectContaining({ name: 'Renamed', coffeeWave: 3 }));
  await updateCoffeeShop('shop', { coffeeWave: null });
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/ModerationShops', expect.objectContaining({ coffeeWave: null }));
  await updateCoffeeShop('shop', { coffeeWave: 4 });
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/ModerationShops', expect.objectContaining({ coffeeWave: 4 }));
});

test.each([undefined, 0, 5, 1.5, 'Specialty', 'Roastery', 'Cafe', '3'])('invalid values are never inferred from a shop type or converted into a wave: %s', value => {
  expect(parseCoffeeWave(value)).toBeNull();
});
