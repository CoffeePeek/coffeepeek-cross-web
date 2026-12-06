import type { Touch } from '../src/api/attribution';

const descriptors = new Map(['window', 'document', 'navigator'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const start = Date.parse('2026-11-27T12:00:00Z');
let now: number;
let identity: { userId: string | null; sdkDistinctId: string };
let consent: 'accepted' | 'declined';
let session: Storage;
let api: { touch: jest.Mock; claim: jest.Mock; revoke: jest.Mock; download: jest.Mock; share: jest.Mock };
let attribution: typeof import('../src/lib/attribution');

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; }, clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
}
function evidence(): Touch {
  return {
    touchId: 'original-touch', receipt: 'original-30-day-receipt', receiptExpiresAtUtc: new Date(start + 30 * 86400000).toISOString(),
    observerToken: 'original-24-hour-observer', observerTokenExpiresAtUtc: new Date(start + 86400000).toISOString(),
  };
}
function access() { return { allowed: true, checking: false, userId: identity.userId, guestAllowed: true }; }

beforeEach(() => {
  jest.resetModules(); now = start; consent = 'accepted'; identity = { userId: null, sdkDistinctId: 'sdk-guest' }; session = storage();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    location: { origin: 'https://coffeepeek.by', pathname: '/shops', href: 'https://coffeepeek.by/shops' },
    sessionStorage: session, localStorage: storage(),
  } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { visibilityState: 'visible', referrer: '' } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', maxTouchPoints: 0 } });
  api = {
    touch: jest.fn(async () => evidence()), claim: jest.fn(async () => ({})), revoke: jest.fn(async () => {}),
    download: jest.fn(async () => ({ downloadPath: '/download/android?handoff=opaque_123' })),
    share: jest.fn(async () => ({ publicUrl: 'https://coffeepeek.by/l/public_share_code_123' })),
  };
  jest.doMock('../src/api/attribution', () => ({ attributionApi: api }));
  jest.doMock('../src/lib/analytics', () => ({ getAnalyticsIdentity: () => identity, captureAnalyticsEvent: jest.fn() }));
  jest.doMock('../src/lib/analyticsConsent', () => ({ getAnalyticsConsent: () => consent }));
  attribution = require('../src/lib/attribution');
  attribution.configureAttribution('test', 'staging', null);
});

afterEach(() => {
  jest.restoreAllMocks();
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

test('download retains original receipt attribution after 25 hours in an already observed tab', async () => {
  const runtime = attribution.getAttribution(); runtime.setAccess(access()); runtime.pageReady(); await runtime.flush();
  now += 25 * 3600000; await runtime.flush();

  expect(await attribution.attributedDownloadPath('google_play', '/download/android')).toBe('/download/android?handoff=opaque_123');
  expect(api.download).toHaveBeenCalledWith('google_play', undefined, 'original-30-day-receipt', undefined);
  expect(api.touch).toHaveBeenCalledTimes(1);
  expect(api.revoke).not.toHaveBeenCalled();
  expect(runtime.liveObserverToken).toBeUndefined();
});

test('persisted receipt attribution survives resume and a failed fresh-observer request', async () => {
  session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: evidence(), actor: null, sdkDistinctId: 'sdk-guest' }));
  now += 25 * 3600000;
  const runtime = attribution.getAttribution(); runtime.setAccess(access()); await runtime.flush();
  api.touch.mockRejectedValueOnce(new TypeError('offline'));
  runtime.pageReady(); await runtime.flush();

  await attribution.attributedDownloadPath('google_play', '/download/android');
  expect(api.download).toHaveBeenCalledWith('google_play', undefined, 'original-30-day-receipt', undefined);
  expect(api.touch.mock.calls[0][3]).toBeUndefined();
  expect(api.revoke).not.toHaveBeenCalled();
});

test('sharing omits an expired observer while the same account can still use its receipt for downloads', async () => {
  identity = { userId: 'account-a', sdkDistinctId: 'account-a' };
  attribution.configureAttribution('test', 'staging', 'account-a');
  const runtime = attribution.getAttribution(); runtime.setAccess(access()); runtime.pageReady(); await runtime.flush();
  now += 25 * 3600000; await runtime.flush();

  expect(await attribution.prepareShareUrl('/users/public-user', 'profile')).toBe('https://coffeepeek.by/l/public_share_code_123');
  expect(api.share).toHaveBeenCalledWith({ kind: 'entity', entityType: 'user', slug: 'public-user' }, 'profile', undefined);
  await attribution.attributedDownloadPath('google_play', '/download/android');
  expect(api.download).toHaveBeenCalledWith('google_play', undefined, 'original-30-day-receipt', undefined);
});

test('receipt expiry still prevents its use for downloads', async () => {
  const runtime = attribution.getAttribution(); runtime.setAccess(access()); runtime.pageReady(); await runtime.flush();
  now += 31 * 86400000;
  expect(await attribution.attributedDownloadPath('google_play', '/download/android')).toBe('/download/android');
  expect(api.download).not.toHaveBeenCalled();
});

test('consent withdrawal revokes an expired observer and removes its still-valid download receipt', async () => {
  const runtime = attribution.getAttribution(); runtime.setAccess(access()); runtime.pageReady(); await runtime.flush();
  now += 25 * 3600000; consent = 'declined';
  runtime.setAccess({ ...access(), allowed: false }); await runtime.flush();
  expect(await attribution.attributedDownloadPath('google_play', '/download/android')).toBe('/download/android');
  expect(api.revoke).toHaveBeenCalledWith('original-24-hour-observer');
  expect(api.download).not.toHaveBeenCalled();
});

test('switching accounts never transfers an expired-observer receipt to the new account', async () => {
  identity = { userId: 'account-a', sdkDistinctId: 'account-a' };
  const runtime = attribution.getAttribution(); runtime.setAccess(access()); runtime.pageReady(); await runtime.flush();
  now += 25 * 3600000;
  identity = { userId: 'account-b', sdkDistinctId: 'account-b' };
  runtime.setAccess(access()); await runtime.flush();
  expect(await attribution.attributedDownloadPath('google_play', '/download/android')).toBe('/download/android');
  expect(api.revoke).toHaveBeenCalledWith('original-24-hour-observer');
  expect(api.download).not.toHaveBeenCalled();
  expect(runtime.evidence).toBeUndefined();
});
