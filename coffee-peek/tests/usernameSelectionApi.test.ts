jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: '/backend', API_ENDPOINTS: { USER: {
    PROFILE: '/api/users/me', SELECT_USERNAME: '/api/users/me/username-selection',
  } },
}));
jest.mock('../src/api/core/httpClient', () => ({
  httpClient: { get: jest.fn(), put: jest.fn() }, TokenManager: {},
}));
jest.mock('../src/api/core/interceptors', () => ({ ensureFreshAccessToken: jest.fn(), pickAuthTokens: jest.fn() }));
import { getProfile, selectUsername } from '../src/api/auth';
import { httpClient } from '../src/api/core/httpClient';
import { queryClient } from '../src/lib/queryClient';

beforeEach(() => { jest.clearAllMocks(); queryClient.clear(); });
afterEach(() => queryClient.clear());

test('requirement checks bypass the browser profile cache', async () => {
  jest.mocked(httpClient.get).mockResolvedValue({ data: { usernameSelectionRequired: true } } as never);
  expect((await getProfile()).data.usernameSelectionRequired).toBe(true);
  expect(httpClient.get).toHaveBeenCalledWith('/api/users/me', { requiresAuth: true, cache: 'no-store' });
});

test('selection uses the one-time PUT contract and invalidates cached user addresses', async () => {
  const result = { username: 'Кофе_123', usernameSelectionRequired: false };
  jest.mocked(httpClient.put).mockResolvedValue({ data: result } as never);
  queryClient.setQueryData(['publicAddress', 'users', 'generated'], { slug: 'generated' });
  expect(await selectUsername('Кофе_123')).toEqual(result);
  expect(httpClient.put).toHaveBeenCalledWith('/api/users/me/username-selection', { username: 'Кофе_123' }, { requiresAuth: true });
  expect(queryClient.getQueryData(['publicAddress', 'users', 'generated'])).toBeUndefined();
});

test.each([
  { username: 'coffee' },
  { username: 'coffee', usernameSelectionRequired: true },
  { username: 'different', usernameSelectionRequired: false },
])('an incomplete or mismatched response never claims successful selection: %p', async data => {
  jest.mocked(httpClient.put).mockResolvedValue({ data } as never);
  await expect(selectUsername('coffee')).rejects.toThrow('Invalid username selection response');
});

test('the typed backend error is preserved for conflict/taken handling', async () => {
  const error = { status: 409, errorCode: 'USERNAME_TAKEN' };
  jest.mocked(httpClient.put).mockRejectedValue(error);
  await expect(selectUsername('coffee')).rejects.toBe(error);
});
