jest.mock('../src/api/auth', () => ({ googleLogin: jest.fn() }));
jest.mock('../src/utils/errorHandler', () => ({ getGoogleAuthErrorMessage: () => 'Ошибка Google' }));
jest.mock('../src/utils/logger', () => ({ logger: { error: jest.fn() } }));
jest.mock('../src/components/Icon', () => ({ GoogleLogo: () => null }));
jest.mock('../src/lib/googleIdentity', () => ({
  getGoogleClientId: () => 'test-client', isGoogleAuthConfigured: () => true,
  loadGoogleIdentity: jest.fn(),
}));

import React from 'react';
import { googleLogin } from '../src/api/auth';
import { loadGoogleIdentity } from '../src/lib/googleIdentity';
import GoogleSignInButton from '../src/components/GoogleSignInButton';

type CredentialCallback = (response: { credential: string }) => Promise<void>;
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}
const settle = () => new Promise<void>(resolve => setImmediate(resolve));
const response = (accessToken: string) => ({ success: true, message: '', data: { accessToken } });

// Exercise the actual effect/callback in Node, without a DOM renderer or Google/network access.
function lifetime() {
  const state: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  let stateIndex = 0;
  let refIndex = 0;
  let effect: React.EffectCallback = () => undefined;
  let cleanup: ReturnType<React.EffectCallback>;
  const callbacks: CredentialCallback[] = [];
  const onAuthenticated = jest.fn();
  const onError = jest.fn();
  jest.spyOn(React, 'useState').mockImplementation(((initial: unknown) => {
    const index = stateIndex++;
    if (index >= state.length) state[index] = initial;
    return [state[index], (next: unknown) => { state[index] = next; }];
  }) as typeof React.useState);
  jest.spyOn(React, 'useRef').mockImplementation((initial: unknown) => {
    const index = refIndex++;
    refs[index] ??= { current: initial };
    return refs[index] as never;
  });
  jest.spyOn(React, 'useEffect').mockImplementation(create => { effect = create; });
  jest.mocked(loadGoogleIdentity).mockResolvedValue({
    initialize: ({ callback }) => { callbacks.push(callback as CredentialCallback); },
    renderButton: jest.fn(),
  });
  return {
    busy: () => state[0], ready: () => state[1], callbacks, onAuthenticated, onError,
    render(dark: boolean) {
      stateIndex = 0;
      refIndex = 0;
      GoogleSignInButton({ dark, onAuthenticated, onError });
      refs[0].current = { clientWidth: 320, innerHTML: '' };
      if (typeof cleanup === 'function') cleanup();
      cleanup = effect();
    },
    close() { if (typeof cleanup === 'function') cleanup(); },
  };
}

let originalStorage: PropertyDescriptor | undefined;
let originalAnimationFrame: PropertyDescriptor | undefined;
beforeEach(() => {
  jest.clearAllMocks();
  originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  originalAnimationFrame = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem: jest.fn() } });
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true, value: (callback: FrameRequestCallback) => { callback(0); return 1; },
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const [key, original] of [['localStorage', originalStorage], ['requestAnimationFrame', originalAnimationFrame]] as const) {
    if (original) Object.defineProperty(globalThis, key, original);
    else Reflect.deleteProperty(globalThis, key);
  }
});

test('a pending Google login is aborted on theme change and the replacement button can sign in', async () => {
  const h = lifetime();
  jest.mocked(googleLogin).mockImplementationOnce((_credential, signal) => new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true });
  }));
  h.render(false);
  await settle();
  const pending = h.callbacks[0]({ credential: 'old-credential' });
  const signal = jest.mocked(googleLogin).mock.calls[0][1]!;
  expect(h.busy()).toBe(true);
  h.render(true);
  expect(signal.aborted).toBe(true);
  expect(h.busy()).toBe(false);
  expect(h.ready()).toBe(false);
  await pending;
  await settle();
  expect(h.ready()).toBe(true);
  expect(h.onAuthenticated).not.toHaveBeenCalled();
  expect(h.onError).not.toHaveBeenCalled();
  jest.mocked(googleLogin).mockResolvedValueOnce(response('replacement-token'));
  await h.callbacks[1]({ credential: 'new-credential' });
  expect(h.onAuthenticated).toHaveBeenCalledTimes(1);
  expect(h.onAuthenticated).toHaveBeenCalledWith('replacement-token');
  expect(h.busy()).toBe(false);
  h.close();
});

test('a late cancelled result cannot authenticate or clear the next theme lifetime’s busy state', async () => {
  const h = lifetime();
  const oldRequest = deferred<Awaited<ReturnType<typeof googleLogin>>>();
  const newRequest = deferred<Awaited<ReturnType<typeof googleLogin>>>();
  jest.mocked(googleLogin).mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise);
  h.render(false);
  await settle();
  const oldLogin = h.callbacks[0]({ credential: 'old-credential' });
  h.render(true);
  expect(h.busy()).toBe(false);
  await settle();
  const newLogin = h.callbacks[1]({ credential: 'new-credential' });
  expect(h.busy()).toBe(true);
  oldRequest.resolve(response('old-token'));
  await oldLogin;
  expect(h.busy()).toBe(true);
  expect(h.onAuthenticated).not.toHaveBeenCalled();
  newRequest.resolve(response('new-token'));
  await newLogin;
  expect(h.onAuthenticated).toHaveBeenCalledTimes(1);
  expect(h.onAuthenticated).toHaveBeenCalledWith('new-token');
  expect(h.onError).not.toHaveBeenCalled();
  expect(h.busy()).toBe(false);
  h.close();
});
