import { AttributionRuntime, type AttributionIdentity } from '../src/lib/attributionRuntime';
import type { Touch } from '../src/api/attribution';

function storage() { const values = new Map<string, string>(); return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); }, values }; }
function fixture() {
  const now = Date.parse('2026-11-27T12:00:00Z');
  let identity: AttributionIdentity | null = { userId: null, sdkDistinctId: 'sdk-guest', sessionId: 'sdk-session' };
  let visible = true; let path = '/shops'; let count = 0;
  const session = storage(), local = storage();
  const touch: Touch = { touchId: 'touch-1', receipt: 'private-receipt', observerToken: 'private-observer', receiptExpiresAtUtc: new Date(now + 86400000).toISOString(), observerTokenExpiresAtUtc: new Date(now + 3600000).toISOString() };
  const deps = { touch: jest.fn(async () => touch), claim: jest.fn(async () => ({})), revoke: jest.fn(async () => {}), identity: jest.fn(() => identity), entry: jest.fn(() => ({ kind: 'external' as const, landingPath: '/shops', referrerOrigin: 'https://www.google.com' })), visible: () => visible, pathname: () => path, context: { appVersion: 'test', environment: 'staging' as const }, session, local, now: () => now, uuid: () => `operation-${++count}` };
  const runtime = new AttributionRuntime(deps);
  const access = { allowed: true, checking: false, userId: null as string | null, guestAllowed: true };
  return { runtime, deps, access, touch, session, local, setIdentity: (value: AttributionIdentity | null) => { identity = value; }, setVisible: (value: boolean) => { visible = value; }, setPath: (value: string) => { path = value; } };
}
test.each([false, true])('no observations or SDK identity reads until permission, checking=%s', async checking => {
  const f = fixture(); f.runtime.setCode('valid_public_code_123');
  f.runtime.setAccess({ ...f.access, allowed: false, checking }); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).not.toHaveBeenCalled(); expect(f.deps.identity).not.toHaveBeenCalled(); expect(f.session.values.size).toBe(0);
});
test('a hidden page and a pending destination do not create observations', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); await f.runtime.flush(); expect(f.deps.touch).not.toHaveBeenCalled();
  f.setVisible(false); f.runtime.pageReady(); await f.runtime.flush(); expect(f.deps.touch).not.toHaveBeenCalled();
  f.setVisible(true); f.setPath('/shops/new-destination'); await f.runtime.flush(); expect(f.deps.touch).not.toHaveBeenCalled();
  f.runtime.pageReady(); await f.runtime.flush(); expect(f.deps.touch).toHaveBeenCalledTimes(1);
});
test('repeated ready callbacks create one tracked observation with the actual SDK IDs', async () => {
  const f = fixture(); f.runtime.setCode('valid_public_code_123'); f.runtime.setAccess(f.access);
  f.runtime.pageReady(); f.runtime.pageReady(); await f.runtime.flush(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(1);
  expect(f.deps.touch.mock.calls[0]).toEqual([{ kind: 'tracked_link', code: 'valid_public_code_123' }, expect.objectContaining({ sdkDistinctId: 'sdk-guest', sessionId: 'sdk-session', platform: 'web', permissionBasis: 'browser_opt_in' }), 'operation-1', undefined, expect.any(AbortSignal)]);
  expect(f.runtime.evidence).toEqual(f.touch);
});
test('guest evidence is claimed after login and is not observed twice', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.runtime.setAccess({ ...f.access, checking: true }); await f.runtime.flush();
  f.setIdentity({ userId: 'account-a', sdkDistinctId: 'account-a' }); f.runtime.setAccess({ ...f.access, userId: 'account-a' }); await f.runtime.flush();
  expect(f.deps.claim).toHaveBeenCalledWith('private-receipt', expect.objectContaining({ sdkDistinctId: 'account-a' }), 'operation-2', 'private-observer', expect.any(AbortSignal));
  expect(f.deps.touch).toHaveBeenCalledTimes(1); expect(f.runtime.evidence).toEqual(f.touch);
});
test('a delayed SDK identity wake-up after a paused observation still attaches the guest', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.setIdentity(null); f.runtime.setAccess({ ...f.access, userId: 'account-a' });
  await Promise.resolve();
  f.setIdentity({ userId: 'account-a', sdkDistinctId: 'account-a' }); void f.runtime.flush();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(f.deps.claim).toHaveBeenCalledTimes(1);
  expect(f.runtime.evidence).toEqual(f.touch);
});
test('turning off analytics keeps only the public functional link code', async () => {
  const f = fixture(); f.setIdentity({ userId: 'account-a', sdkDistinctId: 'account-a' });
  f.runtime.setCode('valid_public_code_123'); f.runtime.setAccess({ ...f.access, userId: 'account-a' }); f.runtime.pageReady(); await f.runtime.flush();
  f.runtime.setAccess({ ...f.access, userId: 'account-a', allowed: false }); await f.runtime.flush();
  expect(f.runtime.code).toBe('valid_public_code_123'); expect(f.runtime.evidence).toBeUndefined(); expect(f.session.values.size).toBe(0);
});
test('switching accounts revokes the previous observer and clears its source', async () => {
  const f = fixture(); f.setIdentity({ userId: 'account-a', sdkDistinctId: 'account-a' });
  f.runtime.setCode('valid_public_code_123'); f.runtime.setAccess({ ...f.access, userId: 'account-a' }); f.runtime.pageReady(); await f.runtime.flush();
  f.setIdentity({ userId: 'account-b', sdkDistinctId: 'account-b' }); f.runtime.setAccess({ ...f.access, userId: 'account-b' }); await f.runtime.flush();
  expect(f.deps.revoke).toHaveBeenCalledWith('private-observer'); expect(f.runtime.code).toBeUndefined(); expect(f.runtime.evidence).toBeUndefined(); expect(f.session.values.size).toBe(0); expect(f.deps.claim).not.toHaveBeenCalled();
});
test('revocation failure retains only a bounded credential and no observation context', async () => {
  const f = fixture(); f.deps.revoke.mockRejectedValue(new TypeError('offline'));
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.runtime.setAccess({ ...f.access, allowed: false }); await f.runtime.flush(); await Promise.resolve();
  expect(f.session.values.size).toBe(0);
  const retained = JSON.stringify([...f.local.values.values()]);
  expect(retained).toContain('private-observer'); for (const secret of ['private-receipt', 'sdk-guest', 'touch-1', 'google.com']) expect(retained).not.toContain(secret);
  f.deps.revoke.mockResolvedValue(undefined); f.runtime.retryRevocations(); await Promise.resolve(); await Promise.resolve();
  expect(f.local.values.size).toBe(0);
});
test('a response arriving after permission withdrawal is revoked and never saved', async () => {
  const f = fixture(); let finish!: (value: Touch) => void;
  f.deps.touch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await Promise.resolve(); await Promise.resolve();
  f.runtime.setAccess({ ...f.access, allowed: false }); finish(f.touch); await f.runtime.flush();
  expect(f.deps.revoke).toHaveBeenCalledWith('private-observer'); expect(f.session.values.size).toBe(0); expect(f.runtime.evidence).toBeUndefined();
});
test('an ordinary network retry preserves the observation and idempotency key', async () => {
  const f = fixture(); f.deps.touch.mockRejectedValueOnce(new TypeError('offline'));
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2); expect(f.deps.touch.mock.calls[0][2]).toBe(f.deps.touch.mock.calls[1][2]);
});
test('native guest capabilities are not inferred for a disabled web guest', async () => {
  const f = fixture(); f.runtime.setAccess({ ...f.access, guestAllowed: false }); f.runtime.pageReady(); await f.runtime.flush(); expect(f.deps.touch).not.toHaveBeenCalled();
});
test('a declined visit does not replay referrer or campaign data after a later opt-in', async () => {
  const f = fixture(); f.runtime.withdraw(); f.runtime.pageReady();
  f.runtime.setAccess(f.access); await f.runtime.flush(); expect(f.deps.entry).not.toHaveBeenCalled(); expect(f.deps.touch.mock.calls[0][0]).toEqual({ kind: 'external', landingPath: '/' });
});

test('first opt-in preserves the current incoming source after initial permission checks', async () => {
  const f = fixture();
  f.runtime.setAccess({ ...f.access, allowed: false, checking: true });
  f.runtime.pageReady(); await f.runtime.flush();
  f.runtime.setAccess({ ...f.access, allowed: false, checking: false });
  await f.runtime.flush();
  expect(f.deps.entry).not.toHaveBeenCalled();
  expect(f.deps.touch).not.toHaveBeenCalled();
  f.runtime.setAccess(f.access); await f.runtime.flush();
  expect(f.deps.entry).toHaveBeenCalledTimes(1);
  expect(f.deps.touch.mock.calls[0][0]).toEqual(f.deps.entry.mock.results[0].value);
});

test('losing a previously granted permission still suppresses the old incoming source', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); await f.runtime.flush();
  f.runtime.setAccess({ ...f.access, allowed: false }); f.runtime.pageReady();
  f.runtime.setAccess(f.access); await f.runtime.flush();
  expect(f.deps.entry).not.toHaveBeenCalled();
  expect(f.deps.touch.mock.calls[0][0]).toEqual({ kind: 'external', landingPath: '/' });
});
