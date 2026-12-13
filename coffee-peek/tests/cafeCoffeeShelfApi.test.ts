jest.mock('../src/utils/logger', () => ({ logger: { warn: jest.fn(), log: jest.fn(), error: jest.fn() } }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn() } }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {
  COFFEE_SHOP: { BY_SLUG: (slug: string) => `/api/CoffeeShops/${encodeURIComponent(slug)}` },
} }));

import { httpClient } from '../src/api/core/httpClient';
import { getCafeCoffeeShelf } from '../src/api/cafeCoffeeShelf';

test('branch inventory loads anonymously with no credentials or HTTP cache', async () => {
  const signal = new AbortController().signal;
  const data = { shelfVersion: 'opaque', items: [{ coffeeSlug: 'guji', coffeeName: 'Гуджи', roasterName: 'Утро', weightGrams: 250 }] };
  jest.mocked(httpClient.get).mockResolvedValue({ isSuccess: true, message: '', data });
  await expect(getCafeCoffeeShelf('café', signal)).resolves.toEqual(data);
  expect(httpClient.get).toHaveBeenCalledWith('/api/CoffeeShops/caf%C3%A9/coffee-shelf', {
    requiresAuth: false, credentials: 'omit', cache: 'no-store', signal,
  });
});
