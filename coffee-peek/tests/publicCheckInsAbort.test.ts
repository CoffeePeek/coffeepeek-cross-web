jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn() } }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: { CHECK_IN: { BASE: '/api/v1/check-ins' } } }));
jest.mock('../src/utils/logger', () => ({ logger: { warn: jest.fn() } }));
import { getPublicCheckIns } from '../src/api/coffeeshop';
import { httpClient } from '../src/api/core/httpClient';

test('public shop cursor requests forward cancellation without requiring authentication', async () => {
  const abort = new AbortController();
  const filters = { coffeeShopSlug: 'coffee', cursor: 'next-page', pageSize: 10 };
  jest.mocked(httpClient.get).mockResolvedValue({ data: { items: [], nextCursor: null } } as never);
  await getPublicCheckIns(filters, abort.signal);
  expect(httpClient.get).toHaveBeenCalledWith('/api/v1/check-ins', { params: filters, requiresAuth: false, signal: abort.signal });
});
