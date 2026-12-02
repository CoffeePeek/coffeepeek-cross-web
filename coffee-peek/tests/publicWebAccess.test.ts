jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.example', API_GATEWAY_URL: 'https://api.example',
  buildUrlWithParams: (path: string) => path,
}));
jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../src/utils/errorHandler', () => ({ getErrorMessageByStatus: (status: number) => `HTTP ${status}` }));
jest.mock('../src/realtime/forceLogout', () => ({ emitSessionInvalidated: jest.fn() }));

import { QueryClient } from '@tanstack/react-query';
import HttpClient from '../src/api/core/httpClient';
import { ensureFreshAccessToken, TokenManager, tryRefreshAccessToken } from '../src/api/core/interceptors';
import { setPublicBrowsing } from '../src/api/core/webAccessMode';
import { changeCatalogSession } from '../src/lib/catalogSession';
import { emitSessionInvalidated } from '../src/realtime/forceLogout';

const client = new HttpClient('https://api.example');
const originalFetch = globalThis.fetch;
const json = (data: unknown, status = 200) => new Response(JSON.stringify({ isSuccess: status < 400, data }), {
  status, headers: { 'Content-Type': 'application/json' },
});
const token = (subject = 'account-a') => `header.${Buffer.from(JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`;
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}
function anonymousRequest(options: RequestInit | undefined) {
  expect(options?.credentials).toBe('omit');
  expect(new Headers(options?.headers).has('Authorization')).toBe(false);
}

beforeEach(() => {
  setPublicBrowsing(false);
  TokenManager.setAccessToken('reset-refresh-state');
  TokenManager.clearTokens();
  changeCatalogSession(null, true);
  jest.mocked(emitSessionInvalidated).mockClear();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  TokenManager.clearTokens();
  setPublicBrowsing(false);
});

test('public detail requests strip caller and stored credentials, and a 401 never refreshes or logs out', async () => {
  setPublicBrowsing(true);
  TokenManager.setAccessToken('expired-private-token');
  const fetch = jest.fn().mockResolvedValue(json(null, 401));
  globalThis.fetch = fetch;

  await expect(client.get('/api/v1/check-ins/public-post', {
    headers: { Authorization: 'Bearer caller-token' }, credentials: 'include',
  })).rejects.toMatchObject({ status: 401 });

  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe('https://api.example/api/v1/check-ins/public-post');
  anonymousRequest(fetch.mock.calls[0][1]);
  expect(TokenManager.getAccessToken()).toBe('expired-private-token');
  expect(emitSessionInvalidated).not.toHaveBeenCalled();
  expect(await ensureFreshAccessToken('https://api.example')).toBe(false);
  expect(await tryRefreshAccessToken('https://api.example')).toBe('rejected');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('public POST search reads remain functional without authenticating the viewer', async () => {
  setPublicBrowsing(true);
  TokenManager.setAccessToken('expired-private-token');
  const fetch = jest.fn().mockResolvedValue(json({ items: [], totalPages: 0 }));
  globalThis.fetch = fetch;

  await expect(client.post('/api/v1/coffee-shops/search', { filters: {}, page: 1, pageSize: 1 }))
    .resolves.toMatchObject({ data: { items: [], totalPages: 0 } });

  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ filters: {}, page: 1, pageSize: 1 }) });
  anonymousRequest(fetch.mock.calls[0][1]);
});

test.each([200, 401])('public photo HTTP %s ignores stale account credentials and never attempts refresh', async status => {
  setPublicBrowsing(true);
  TokenManager.setAccessToken('malformed-private-token');
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const fetch = jest.fn().mockResolvedValue(status === 200
    ? new Response(bytes, { headers: { 'Content-Type': 'image/png' } })
    : json(null, status));
  globalThis.fetch = fetch;

  const request = client.getPhotoResponse('/api/v1/check-ins/public-post/photos/photo');
  if (status === 200) {
    const result = await request;
    expect(result.status).toBe(200);
    expect(new Uint8Array(await result.blob!.arrayBuffer())).toEqual(bytes);
  } else {
    await expect(request).rejects.toMatchObject({ status });
  }
  expect(fetch).toHaveBeenCalledTimes(1);
  anonymousRequest(fetch.mock.calls[0][1]);
  expect(emitSessionInvalidated).not.toHaveBeenCalled();
});

test('switching to public mode during JSON parsing cannot populate a query cache with a private response', async () => {
  TokenManager.setAccessToken(token());
  const parsing = deferred<void>();
  const body = deferred<unknown>();
  const response = json(null);
  jest.spyOn(response, 'json').mockImplementation(() => { parsing.resolve(); return body.promise; });
  globalThis.fetch = jest.fn().mockResolvedValue(response);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  try {
    const pending = cache.fetchQuery({ queryKey: ['check-in', 'private-post'],
      queryFn: () => client.get('/api/v1/check-ins/private-post').then(result => result.data) });
    await parsing.promise;
    setPublicBrowsing(true);
    body.resolve({ isSuccess: true, data: { text: 'private account content' } });

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(cache.getQueryData(['check-in', 'private-post'])).toBeUndefined();
  } finally {
    cache.clear();
  }
});

test('entering the public boundary discards an account refresh already in flight', async () => {
  TokenManager.setAccessToken('expired-account-token');
  const result = deferred<Response>();
  globalThis.fetch = jest.fn(() => result.promise);
  const refresh = tryRefreshAccessToken('https://api.example');

  setPublicBrowsing(true);
  TokenManager.clearTokens();
  changeCatalogSession(null, true);
  result.resolve(json({ accessToken: token() }));

  expect(await refresh).toBe('error');
  expect(TokenManager.getAccessToken()).toBeNull();
});

test('leaving public mode restores account utility refresh, bearer and cookie behavior', async () => {
  setPublicBrowsing(true);
  TokenManager.setAccessToken('expired-account-token');
  const fresh = token();
  const fetch = jest.fn().mockResolvedValueOnce(json({ accessToken: fresh }))
    .mockResolvedValueOnce(json({ userName: 'account-owner' }));
  globalThis.fetch = fetch;
  expect(await ensureFreshAccessToken('https://api.example')).toBe(false);
  expect(fetch).not.toHaveBeenCalled();

  setPublicBrowsing(false);
  await expect(client.get('/api/users/me')).resolves.toMatchObject({ data: { userName: 'account-owner' } });

  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0]).toEqual(['https://api.example/api/tokens', expect.objectContaining({ method: 'PUT', credentials: 'include' })]);
  expect(fetch.mock.calls[1][0]).toBe('https://api.example/api/users/me');
  expect(fetch.mock.calls[1][1].credentials).toBe('include');
  expect(new Headers(fetch.mock.calls[1][1].headers).get('Authorization')).toBe(`Bearer ${fresh}`);
});
