import { AttributionRuntime, type AttributionIdentity } from '../src/lib/attributionRuntime';
import type { Touch } from '../src/api/attribution';

function storage() { const values = new Map<string, string>(); return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); }, values }; }
function fixture() {
  let now = Date.parse('2026-11-27T12:00:00Z');
  let identity: AttributionIdentity | null = { userId: null, sdkDistinctId: 'sdk-guest', sessionId: 'sdk-session' };
  let visible = true; let path = '/shops'; let count = 0;
  const session = storage(), local = storage();
  const touch: Touch = { touchId: 'touch-1', receipt: 'private-receipt', observerToken: 'private-observer', receiptExpiresAtUtc: new Date(now + 86400000).toISOString(), observerTokenExpiresAtUtc: new Date(now + 3600000).toISOString() };
  const deps = { touch: jest.fn(async (..._args: unknown[]) => touch), claim: jest.fn(async () => ({})), revoke: jest.fn(async () => {}), identity: jest.fn(() => identity), entry: jest.fn(() => ({ kind: 'external' as const, landingPath: '/shops', referrerOrigin: 'https://www.google.com' })), visible: () => visible, pathname: () => path, context: { appVersion: 'test', environment: 'staging' as const }, session, local, now: () => now, uuid: () => `operation-${++count}` };
  const runtime = new AttributionRuntime(deps);
  const access = { allowed: true, checking: false, userId: null as string | null, guestAllowed: true };
  return { runtime, deps, access, touch, session, local, setNow: (value: number) => { now = value; }, setIdentity: (value: AttributionIdentity | null) => { identity = value; }, setVisible: (value: boolean) => { visible = value; }, setPath: (value: string) => { path = value; } };
}
test.each([false, true])('no observations or SDK identity reads until permission, checking=%s', async checking => {
  const f = fixture(); f.runtime.setCode('valid_public_code_123');
  f.runtime.setAccess({ ...f.access, allowed: false, checking }); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).not.toHaveBeenCalled(); expect(f.deps.identity).not.toHaveBeenCalled(); expect(f.deps.entry).not.toHaveBeenCalled(); expect(f.session.values.size).toBe(0);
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
test('a successfully loaded entry retains its allowed source while SDK identity catches up', async () => {
  const f = fixture();
  f.setIdentity(null);
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).not.toHaveBeenCalled();
  const nextEntry = { kind: 'external' as const, landingPath: '/coffee-shops/mroya', referrerOrigin: '' };
  f.deps.entry.mockReturnValue(nextEntry);
  f.setPath('/coffee-shops/mroya'); f.runtime.pageReady(); await f.runtime.flush();
  f.setIdentity({ userId: null, sdkDistinctId: 'sdk-guest' }); await f.runtime.flush();
  expect(f.deps.entry).toHaveBeenCalledTimes(1);
  expect(f.deps.touch).toHaveBeenCalledTimes(1);
  expect(f.deps.touch.mock.calls[0][0]).toEqual({ kind: 'external', landingPath: '/shops', referrerOrigin: 'https://www.google.com' });
});

test('a permitted entry retry uses the same source and idempotency key after internal navigation', async () => {
  const f = fixture();
  f.deps.touch.mockRejectedValueOnce(new TypeError('offline'));
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.setPath('/coffee-shops/mroya'); f.deps.entry.mockReturnValue({ kind: 'external', landingPath: '/coffee-shops/mroya', referrerOrigin: '' });
  f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.deps.touch.mock.calls[1][0]).toEqual(f.deps.touch.mock.calls[0][0]);
  expect(f.deps.touch.mock.calls[1][2]).toBe(f.deps.touch.mock.calls[0][2]);
});

test('withdrawing consent discards a pending source even while the SDK is loading', async () => {
  const f = fixture(); f.setIdentity(null);
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.entry).toHaveBeenCalledTimes(1); expect(f.deps.touch).not.toHaveBeenCalled();
  expect(f.session.values.size).toBe(0);
  f.runtime.withdraw(); await f.runtime.flush();
  f.setIdentity({ userId: null, sdkDistinctId: 'sdk-guest' });
  f.runtime.setAccess(f.access); await f.runtime.flush();
  expect(f.deps.touch.mock.calls[0][0]).toEqual({ kind: 'external', landingPath: '/' });
  expect(f.deps.entry).toHaveBeenCalledTimes(1);
});

test('switching signed-in accounts before SDK readiness cannot transfer the pending source', async () => {
  const f = fixture(); f.setIdentity(null);
  f.runtime.setAccess({ ...f.access, userId: 'account-a' }); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.entry).toHaveBeenCalledTimes(1); expect(f.deps.touch).not.toHaveBeenCalled();
  f.runtime.setAccess({ ...f.access, userId: 'account-b', allowed: false, checking: true }); await f.runtime.flush();
  f.setIdentity({ userId: 'account-b', sdkDistinctId: 'account-b' });
  f.runtime.setAccess({ ...f.access, userId: 'account-b' }); await f.runtime.flush();
  expect(f.deps.touch).not.toHaveBeenCalled(); expect(f.session.values.size).toBe(0);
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

test.each(['2026-11-27T11:59:59Z', '2026-11-27T12:00:00Z', 'invalid', undefined])('a persisted receipt cannot reuse an expired or invalid observer (%s)', async expiry => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({
    touch: { ...f.touch, observerTokenExpiresAtUtc: expiry }, actor: null, sdkDistinctId: 'sdk-guest',
  }));
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(1);
  expect(f.deps.touch.mock.calls[0][3]).toBeUndefined();
  expect(f.deps.claim).not.toHaveBeenCalled();
  expect(f.runtime.evidence).toEqual(f.touch);
});

test('a long-lived tab retains its receipt and starts the next entry without its expired observer', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.setNow(Date.parse(f.touch.observerTokenExpiresAtUtc));
  expect(f.runtime.evidence).toEqual(f.touch);
  expect(f.runtime.liveObserverToken).toBeUndefined();
  const renewed = { ...f.touch, observerToken: 'renewed-observer', observerTokenExpiresAtUtc: '2026-11-28T13:00:00Z', receiptExpiresAtUtc: '2026-12-01T13:00:00Z' };
  f.deps.touch.mockResolvedValueOnce(renewed);
  f.runtime.setCode('next_public_code_123'); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.deps.touch.mock.calls[1][3]).toBeUndefined();
  expect(f.runtime.evidence).toEqual(renewed);
});

test.each(['OBSERVER_EXPIRED', 'OBSERVER_INVALID'])('a server-rejected observer (%s) is replaced once without retrying its old operation', async errorCode => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  f.deps.touch.mockRejectedValueOnce({ status: 401, errorCode });
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.deps.touch.mock.calls[0][3]).toBe('private-observer');
  expect(f.deps.touch.mock.calls[1][3]).toBeUndefined();
  expect(f.deps.touch.mock.calls[0][2]).not.toBe(f.deps.touch.mock.calls[1][2]);
  expect(f.runtime.evidence).toEqual(f.touch);
});

test('a 25-hour old observer does not expire its 30-day receipt or create another touch in a long-lived tab', async () => {
  const f = fixture();
  f.touch.observerTokenExpiresAtUtc = '2026-11-28T12:00:00Z';
  f.touch.receiptExpiresAtUtc = '2026-12-27T12:00:00Z';
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.setNow(Date.parse('2026-11-28T13:00:00Z')); await f.runtime.flush();
  expect(f.runtime.evidence).toEqual(f.touch);
  expect(f.runtime.liveObserverToken).toBeUndefined();
  expect(f.deps.touch).toHaveBeenCalledTimes(1);
  expect(f.deps.revoke).not.toHaveBeenCalled();
  expect([...f.session.values.values()][0]).toContain('private-receipt');
});

test('a resumed receipt is retained without reusing its expired observer for a guest claim', async () => {
  const f = fixture();
  f.touch.observerTokenExpiresAtUtc = '2026-11-28T12:00:00Z';
  f.touch.receiptExpiresAtUtc = '2026-12-27T12:00:00Z';
  f.setNow(Date.parse('2026-11-28T13:00:00Z'));
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  f.runtime.setAccess(f.access); await f.runtime.flush();
  expect(f.runtime.evidence).toEqual(f.touch);
  f.setIdentity({ userId: 'account-a', sdkDistinctId: 'account-a' });
  f.runtime.setAccess({ ...f.access, userId: 'account-a' }); await f.runtime.flush();
  expect(f.deps.claim).not.toHaveBeenCalled();
  expect(f.deps.touch).not.toHaveBeenCalled();
  expect(f.deps.revoke).not.toHaveBeenCalled();
  expect([...f.session.values.values()][0]).toContain('private-receipt');
  expect(f.runtime.evidence).toBeUndefined(); // Guest evidence is not exposed as account-owned before a successful claim.
});

test('a failed fresh-observer request retains the old valid receipt and its network retry key', async () => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  f.deps.touch.mockRejectedValueOnce({ status: 401, errorCode: 'OBSERVER_EXPIRED' })
    .mockRejectedValueOnce(new TypeError('offline'));
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.runtime.evidence).toMatchObject({ receipt: 'private-receipt', touchId: 'touch-1' });
  expect(f.runtime.liveObserverToken).toBeUndefined();
  expect(f.deps.revoke).not.toHaveBeenCalled();
  const renewed = { ...f.touch, observerToken: 'renewed-observer', receipt: 'new-receipt' };
  f.deps.touch.mockResolvedValueOnce(renewed); await f.runtime.flush();
  expect(f.deps.touch.mock.calls[2][2]).toBe(f.deps.touch.mock.calls[1][2]);
  expect(f.deps.touch.mock.calls[2][3]).toBeUndefined();
  expect(f.runtime.evidence).toEqual(renewed);
});

test('repeated observer errors stop after the request without a credential, without revoking the receipt', async () => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  f.deps.touch.mockRejectedValue({ status: 401, errorCode: 'OBSERVER_INVALID' });
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.deps.touch.mock.calls[1][3]).toBeUndefined();
  expect(f.runtime.evidence).toMatchObject({ receipt: 'private-receipt' });
  expect(f.deps.revoke).not.toHaveBeenCalled();
});

test('withdrawing consent still revokes the observer behind an otherwise valid receipt after its lease expires', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  f.setNow(Date.parse(f.touch.observerTokenExpiresAtUtc));
  f.runtime.setAccess({ ...f.access, allowed: false }); await f.runtime.flush();
  expect(f.deps.revoke).toHaveBeenCalledWith('private-observer');
  expect(f.runtime.evidence).toBeUndefined();
  expect(f.session.values.size).toBe(0);
});

test('a revoked observer is dropped with its receipt and replaced once', async () => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  const renewed = { ...f.touch, observerToken: 'renewed-observer', receipt: 'new-receipt' };
  f.deps.touch.mockRejectedValueOnce({ status: 410, errorCode: 'OBSERVER_REVOKED' }).mockResolvedValueOnce(renewed);
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.deps.touch.mock.calls[0][3]).toBe('private-observer');
  expect(f.deps.touch.mock.calls[1][3]).toBeUndefined();
  expect(f.deps.touch.mock.calls[1][2]).not.toBe(f.deps.touch.mock.calls[0][2]);
  expect(f.runtime.evidence).toEqual(renewed);
  expect(f.deps.revoke).not.toHaveBeenCalled();
});

test('repeated revoked responses stop after one fresh request and leave no stored credential', async () => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  f.deps.touch.mockRejectedValue({ status: 410, errorCode: 'OBSERVER_REVOKED' });
  f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush(); await f.runtime.flush();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  expect(f.session.values.size).toBe(0);
});

test('a claim rejected for a revoked observer starts a fresh observation of the pending entry', async () => {
  const f = fixture();
  f.session.setItem('coffeepeek.attribution.v1', JSON.stringify({ touch: f.touch, actor: null, sdkDistinctId: 'sdk-guest' }));
  f.deps.claim.mockRejectedValueOnce({ status: 410, errorCode: 'OBSERVER_REVOKED' });
  f.setIdentity({ userId: 'account-a', sdkDistinctId: 'account-a' });
  f.runtime.setAccess({ ...f.access, userId: 'account-a' }); f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.claim).toHaveBeenCalledTimes(1);
  expect(f.deps.touch).toHaveBeenCalledTimes(1);
  expect(f.deps.touch.mock.calls[0][3]).toBeUndefined();
});

test('changing the entry during a continued observation does not revoke the observer still in use', async () => {
  const f = fixture(); f.runtime.setAccess(f.access); f.runtime.pageReady(); await f.runtime.flush();
  let finish!: (value: Touch) => void;
  f.deps.touch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  f.runtime.setCode('first_public_code_123'); f.runtime.pageReady(); await Promise.resolve();
  expect(f.deps.touch).toHaveBeenCalledTimes(2);
  f.runtime.setCode('second_public_code_123'); finish(f.touch); await f.runtime.flush();
  expect(f.deps.revoke).not.toHaveBeenCalled();
  f.runtime.pageReady(); await f.runtime.flush();
  expect(f.deps.touch.mock.calls[2][0]).toEqual({ kind: 'tracked_link', code: 'second_public_code_123' });
  expect(f.deps.touch.mock.calls[2][3]).toBe('private-observer');
});
