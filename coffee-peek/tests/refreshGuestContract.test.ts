jest.mock('../src/utils/logger', () => ({ logger: { log: jest.fn(), error: jest.fn() } }));
jest.mock('../src/utils/errorHandler', () => ({ getErrorMessageByStatus: (status: number) => `HTTP ${status}` }));
import { ensureFreshAccessToken, TokenManager, tryRefreshAccessToken } from '../src/api/core/interceptors';
import { UsernameSession, type UsernameSessionState } from '../src/lib/usernameSession';

const originalFetch = globalThis.fetch;
beforeEach(() => { TokenManager.setAccessToken('reset-test-state'); TokenManager.clearTokens(); });
afterEach(() => { globalThis.fetch = originalFetch; TokenManager.clearTokens(); });

test('the production missing-cookie response restores a guest and stops redundant refresh requests', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Refresh token is required' }), { status: 400 }));
  const profile = jest.fn(async () => ({ userCredentialId: 'cred-1', userName: 'coffee' }));
  const states: UsernameSessionState<{ userCredentialId?: string; userName: string }>[] = [];
  const session = new UsernameSession({
    token: () => TokenManager.getAccessToken(), clearToken: () => TokenManager.clearTokens(),
    refresh: () => tryRefreshAccessToken('https://api.example'), profile, select: jest.fn(), beginAccount: jest.fn(),
  }, state => states.push(state));
  await session.restore(false);
  expect(states.at(-1)).toEqual({ status: 'guest' });
  expect(profile).not.toHaveBeenCalled();
  expect(TokenManager.getAccessToken()).toBeNull();
  expect(await ensureFreshAccessToken('https://api.example')).toBe(false);
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
});

test.each([400, 429, 500, 503])('an unrelated HTTP %i still preserves the uncertain-session error', async status => {
  globalThis.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ message: status === 400 ? 'Invalid request' : 'Refresh token is required' }), { status }));
  expect(await tryRefreshAccessToken('https://api.example')).toBe('error');
});

test('a malformed 400 is not treated as a missing session', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue(new Response('{', { status: 400 }));
  expect(await tryRefreshAccessToken('https://api.example')).toBe('error');
});

test.each([401, 403])('HTTP %i rejects the session without parsing its body', async status => {
  const response = new Response('not json', { status });
  const parse = jest.spyOn(response, 'json');
  globalThis.fetch = jest.fn().mockResolvedValue(response);
  expect(await tryRefreshAccessToken('https://api.example')).toBe('rejected');
  expect(parse).not.toHaveBeenCalled();
});

test('a late missing-cookie body cannot mark a newer login as absent', async () => {
  let finish!: (value: unknown) => void;
  let parsing!: () => void;
  const started = new Promise<void>(resolve => { parsing = resolve; });
  const response = { status: 400, ok: false, json: () => { parsing(); return new Promise(resolve => { finish = resolve; }); } } as Response;
  const fetch = jest.fn().mockResolvedValueOnce(response).mockResolvedValueOnce(new Response(null, { status: 401 }));
  globalThis.fetch = fetch;
  const pending = tryRefreshAccessToken('https://api.example');
  await started;
  TokenManager.setAccessToken('newer-login');
  finish({ message: 'Refresh token is required' });
  expect(await pending).toBe('error');
  expect(TokenManager.getAccessToken()).toBe('newer-login');
  TokenManager.clearTokens();
  await ensureFreshAccessToken('https://api.example');
  expect(fetch).toHaveBeenCalledTimes(2);
});
