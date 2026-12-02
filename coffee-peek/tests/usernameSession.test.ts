import { UsernameSession, tokenUsername, usernameSelectionError, type UsernameSessionState } from '../src/lib/usernameSession';
import { getUserId } from '../src/utils/jwt';

interface Profile { userName: string; usernameSelectionRequired?: boolean }
const profile = (name = 'coffee', required?: boolean): Profile => ({
  userName: name, usernameSelectionRequired: required,
});
function token(name: string, id = 'account-a', claim = 'name') {
  const payload = { sub: id, [claim]: name, exp: Math.floor(Date.now() / 1000) + 3600 };
  return `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function harness(initial = profile('generated', true)) {
  let currentToken = token(initial.userName);
  let currentProfile = initial;
  const states: UsernameSessionState<Profile>[] = [];
  const ports = {
    token: () => currentToken,
    clearToken: jest.fn(() => { currentToken = ''; }),
    profile: jest.fn(async () => currentProfile),
    select: jest.fn(async (_username: string): Promise<unknown> => undefined),
    refresh: jest.fn(async (): Promise<'ok' | 'rejected' | 'error'> => {
      currentToken = token(currentProfile.userName, getUserId(currentToken) || 'account-a');
      return 'ok';
    }),
    beginAccount: jest.fn(),
  };
  const session = new UsernameSession(ports, state => states.push(state));
  return { session, ports, states, state: () => states.at(-1)!,
    setProfile: (next: Profile) => { currentProfile = next; },
    setToken: (next: string) => { currentToken = next; }, token: () => currentToken };
}

test('OAuth credentials cannot publish Ready or release a pending action before an explicit choice', async () => {
  const h = harness();
  await h.session.signIn(h.token());
  expect(h.state().status).toBe('required');
  expect(h.states.some(state => state.status === 'ready')).toBe(false);
  expect(h.ports.select).not.toHaveBeenCalled();
  h.ports.select.mockImplementation(async username => { h.setProfile(profile(username, false)); });
  await h.session.select('Кофе_123');
  expect(h.ports.select).toHaveBeenCalledWith('Кофе_123');
  expect(h.ports.refresh).toHaveBeenCalledTimes(1);
  expect(h.state()).toMatchObject({ status: 'ready', profile: { userName: 'Кофе_123' } });
  expect(tokenUsername((h.state() as { token: string }).token)).toBe('Кофе_123');
});

test('restore enforces a server requirement independently of the login page', async () => {
  const h = harness();
  await h.session.restore(false);
  expect(h.state().status).toBe('required');
});

test('the real profile contract without an ID or requirement flag completes password sign-in', async () => {
  const h = harness(profile());
  await h.session.signIn(h.token());
  expect(h.state()).toMatchObject({ status: 'ready', accountId: 'account-a', profile: { userName: 'coffee' } });
  expect(h.ports.refresh).not.toHaveBeenCalled();
});

test('restoration binds an ID-free profile to the token subject, never a public slug', async () => {
  const h = harness({ ...profile(), id: 'public-slug', address: { slug: 'public-slug' } } as Profile);
  await h.session.restore(false);
  expect(h.state()).toMatchObject({ status: 'ready', accountId: 'account-a' });
});

test('restore repairs a stale JWT after a previously committed nickname change', async () => {
  const h = harness(profile('new_name', false));
  h.setToken(token('generated'));
  await h.session.restore(false);
  expect(h.ports.refresh).toHaveBeenCalledTimes(1);
  expect(h.state()).toMatchObject({ status: 'ready', profile: { userName: 'new_name' } });
  expect(h.ports.select).not.toHaveBeenCalled();
});

test('a committed timeout is recovered with profile and token reconciliation, without a second write', async () => {
  const h = harness();
  await h.session.signIn(h.token());
  h.ports.select.mockImplementation(async username => {
    h.setProfile(profile(username, false));
    throw new TypeError('network timeout');
  });
  await h.session.select('selected');
  expect(h.state().status).toBe('ready');
  expect(h.ports.select).toHaveBeenCalledTimes(1);
});

test('a failed refresh keeps the account gated; retry repairs it without resubmitting the username', async () => {
  const h = harness();
  await h.session.restore(false);
  h.ports.select.mockImplementation(async username => { h.setProfile(profile(username, false)); });
  h.ports.refresh.mockResolvedValue('error');
  await h.session.select('selected');
  expect(h.states.some(state => state.status === 'ready')).toBe(false);
  h.ports.refresh.mockImplementation(async () => { h.setToken(token('selected')); return 'ok'; });
  await h.session.restore(false);
  expect(h.state().status).toBe('ready');
  expect(h.ports.select).toHaveBeenCalledTimes(1);
});

test('profile failures fail closed and a retry rechecks the server', async () => {
  const h = harness(profile());
  h.ports.profile.mockRejectedValueOnce(new Error('offline'));
  await h.session.restore(false);
  expect(h.state()).toMatchObject({ status: 'error', error: { kind: 'network' } });
  await h.session.restore(false);
  expect(h.state().status).toBe('ready');
});

test('expired credentials are refreshed before reading a restored profile', async () => {
  const h = harness(profile());
  h.setToken('expired');
  await h.session.restore(false);
  expect(h.ports.refresh).toHaveBeenCalledTimes(1);
  expect(h.state().status).toBe('ready');
});

test('explicit logout does not silently restore the refresh cookie', async () => {
  const h = harness();
  await h.session.restore(true);
  expect(h.state().status).toBe('guest');
  expect(h.ports.refresh).not.toHaveBeenCalled();
  expect(h.ports.profile).not.toHaveBeenCalled();
});

test('a rejected restoration discards the expired credential', async () => {
  const h = harness();
  h.setToken('expired');
  h.ports.refresh.mockResolvedValue('rejected');
  await h.session.restore(false);
  expect(h.ports.clearToken).toHaveBeenCalledTimes(1);
  expect(h.state().status).toBe('guest');
});

test.each(['ab', '_coffee', 'coffee-fan', '1coffee', 'a'.repeat(31), 'A²b', 'AⅣb'])('invalid nickname %s never reaches the API', async username => {
  const h = harness();
  await h.session.restore(false);
  await h.session.select(username);
  expect(h.state()).toMatchObject({ status: 'required', submitting: false, error: { kind: 'invalid' } });
  expect(h.ports.select).not.toHaveBeenCalled();
});

test('taken and already-completed responses remain distinct', () => {
  expect(usernameSelectionError({ status: 409, errorCode: 'USERNAME_TAKEN' }).kind).toBe('taken');
  expect(usernameSelectionError({ status: 409, errorCode: 'USERNAME_SELECTION_ALREADY_COMPLETED' }).kind).toBe('conflict');
});

test('a completion in another tab adopts the server nickname rather than overwriting it', async () => {
  const h = harness();
  await h.session.restore(false);
  h.ports.select.mockImplementation(async () => {
    h.setProfile(profile('other_tab', false));
    throw { status: 409, errorCode: 'USERNAME_SELECTION_ALREADY_COMPLETED' };
  });
  await h.session.select('my_choice');
  expect(h.state()).toMatchObject({ status: 'ready', profile: { userName: 'other_tab' } });
  expect(h.ports.select).toHaveBeenCalledTimes(1);
});

test('duplicate submits share one write', async () => {
  const h = harness();
  await h.session.restore(false);
  const pending = deferred<void>();
  h.ports.select.mockImplementation(() => pending.promise);
  const first = h.session.select('selected');
  await h.session.select('second');
  expect(h.ports.select).toHaveBeenCalledTimes(1);
  h.setProfile(profile('selected', false));
  pending.resolve();
  await first;
  expect(h.state().status).toBe('ready');
});

test('late profile results cannot restore a logged-out account', async () => {
  const h = harness(profile());
  const pending = deferred<Profile>();
  h.ports.profile.mockReturnValueOnce(pending.promise);
  const restore = h.session.restore(false);
  h.session.clear();
  pending.resolve(profile());
  await restore;
  expect(h.state().status).toBe('guest');
  expect(h.states.some(state => state.status === 'ready')).toBe(false);
});

test('late selection cannot refresh or resume work for a different account', async () => {
  const h = harness();
  await h.session.restore(false);
  const pending = deferred<void>();
  h.ports.select.mockImplementation(() => pending.promise);
  const select = h.session.select('selected');
  const next = profile('second_account', false);
  h.setProfile(next);
  h.setToken(token(next.userName, 'account-b'));
  await h.session.signIn(h.token());
  pending.resolve();
  await select;
  expect(h.state()).toMatchObject({ status: 'ready', accountId: 'account-b', profile: { userName: 'second_account' } });
  expect(h.ports.refresh).not.toHaveBeenCalled();
});

test('a token subject change during the profile read never releases Ready', async () => {
  const h = harness(profile());
  const pending = deferred<Profile>();
  h.ports.profile.mockReturnValueOnce(pending.promise);
  const restore = h.session.restore(false);
  h.setToken(token('other', 'account-b'));
  pending.resolve(profile());
  await restore;
  expect(h.state()).toMatchObject({ status: 'error', error: { kind: 'session' } });
});

test('a required username cannot be submitted for a silently replaced account', async () => {
  const h = harness();
  await h.session.restore(false);
  h.setToken(token('other', 'account-b'));
  await h.session.select('selected');
  expect(h.ports.select).not.toHaveBeenCalled();
  expect(h.state()).toMatchObject({ status: 'error', error: { kind: 'session' } });
});

test.each([true, false])('selection completion cannot reconcile a replaced account (committed=%s)', async committed => {
  const h = harness();
  await h.session.restore(false);
  const pending = deferred<void>();
  h.ports.select.mockImplementation(() => pending.promise);
  const select = h.session.select('selected');
  h.setToken(token('other', 'account-b'));
  h.setProfile(profile('other', false));
  if (committed) pending.resolve();
  else pending.reject(new TypeError('timeout'));
  await select;
  expect(h.ports.profile).toHaveBeenCalledTimes(1);
  expect(h.ports.refresh).not.toHaveBeenCalled();
  expect(h.state()).toMatchObject({ status: 'error', error: { kind: 'session' } });
});

test('JWT name and preferred_username contracts are supported', () => {
  expect(tokenUsername(token('coffee'))).toBe('coffee');
  expect(tokenUsername(token('coffee', 'account-a', 'preferred_username'))).toBe('coffee');
});
