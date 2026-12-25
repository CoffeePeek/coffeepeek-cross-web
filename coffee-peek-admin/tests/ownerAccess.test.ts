jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.test', API_GATEWAY_URL: 'https://api.test', API_ENDPOINTS: {},
  buildUrlWithParams: (url: string) => url,
}));
jest.mock('../src/api/auth', () => ({ logout: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/api/owner', () => ({ getOwnerShops: jest.fn() }));

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { JSDOM } from 'jsdom';
import { getOwnerShops } from '../src/api/owner';
import { TokenManager } from '../src/api/core/interceptors';
import { UserProvider, useUser } from '../src/contexts/UserContext';
import { queryClient } from '../src/lib/queryClient';
import { ProtectedRoute } from '../src/routes/ProtectedRoute';

const originalFetch = globalThis.fetch;
const shops = (count: number) => ({ data: Array.from({ length: count }, (_, i) => ({ id: `shop-${i}` })) }) as never;
const jwt = (role: string, sub = 'user-1') =>
  `e30.${Buffer.from(JSON.stringify({ sub, email: 'a@example.com', roles: [role], exp: Date.now() / 1000 + 3600 })).toString('base64url')}.sig`;
let dom: JSDOM;
let root: Root;
let user: ReturnType<typeof useUser>;
const text = () => dom.window.document.body.textContent;
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

/** Restores a session for the role, exactly as a page reload does. */
async function open(path: string, role: string) {
  globalThis.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ accessToken: jwt(role) }), {
    status: 200, headers: { 'content-type': 'application/json' },
  }));
  const Probe = () => { user = useUser(); return null; };
  const page = (name: string, props = {}) => createElement(ProtectedRoute, { ...props, children: createElement('p', null, name) });
  await act(async () => root.render(createElement(UserProvider, null, createElement(Probe),
    createElement(MemoryRouter, { initialEntries: [path] }, createElement(Routes, null,
      createElement(Route, { path: '/login', element: createElement('p', null, 'LOGIN') }),
      createElement(Route, { path: '/dashboard', element: page('DASHBOARD') }),
      createElement(Route, { path: '/my-shops', element: page('MY SHOPS', { requireOwner: true }) }),
      createElement(Route, { path: '/users', element: page('USERS', { requireModerator: true }) }),
      createElement(Route, { path: '/logs', element: page('LOGS', { requireAdmin: true }) }))))));
  await settle();
}

beforeEach(() => {
  jest.clearAllMocks();
  dom = new JSDOM('<div id="root"></div>', { url: 'https://admin.example.com' });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true,
  });
  root = createRoot(dom.window.document.getElementById('root')!);
});

afterEach(async () => {
  await act(async () => root.unmount());
  TokenManager.clearTokens();
  queryClient.clear();
  dom.window.close();
  globalThis.fetch = originalFetch;
});

test('a shop owner without the global Owner role reaches the owner pages', async () => {
  jest.mocked(getOwnerShops).mockResolvedValue(shops(1));
  await open('/my-shops', 'User');
  expect(text()).toBe('MY SHOPS');
  expect(user).toMatchObject({ isOwner: true, isModerator: false, isAdmin: false });
});

test.each(['/users', '/logs'])('owning a shop does not open staff page %s', async (path) => {
  jest.mocked(getOwnerShops).mockResolvedValue(shops(1));
  await open(path, 'User');
  expect(text()).toBe('DASHBOARD');
});

test('a user who owns nothing is sent to login and exposed as signed out', async () => {
  jest.mocked(getOwnerShops).mockResolvedValue(shops(0));
  await open('/dashboard', 'User');
  expect(text()).toBe('LOGIN');
  expect(user.user).toBeNull();
});

test('a failed ownership check offers a retry instead of denying access', async () => {
  jest.mocked(getOwnerShops).mockRejectedValueOnce(Object.assign(new Error('Too many requests'), { status: 429 }));
  await open('/my-shops', 'User');
  expect(text()).toContain('Не удалось проверить доступ');
  expect(user.user).toBeNull();
  jest.mocked(getOwnerShops).mockResolvedValue(shops(1));
  await act(async () => dom.window.document.querySelector('button')!.click());
  await settle();
  expect(text()).toBe('MY SHOPS');
});

test('a moderator works regardless of the ownership check and gets owner pages only with a shop', async () => {
  jest.mocked(getOwnerShops).mockReturnValue(new Promise(() => {}));
  await open('/users', 'Moderator');
  expect(text()).toBe('USERS');
  expect(user.isOwner).toBe(false);
});

test.each([[1, 'MY SHOPS'], [0, 'DASHBOARD']])('a moderator with %i shops opening the owner page lands on %s', async (count, expected) => {
  jest.mocked(getOwnerShops).mockResolvedValue(shops(count));
  await open('/my-shops', 'Moderator');
  expect(text()).toBe(expected);
});

test.each(['Admin', 'Owner'])('%s needs no ownership check', async (role) => {
  await open('/dashboard', role);
  expect(text()).toBe('DASHBOARD');
  expect(getOwnerShops).not.toHaveBeenCalled();
});

test('ownership is never carried over to another account', async () => {
  jest.mocked(getOwnerShops).mockResolvedValueOnce(shops(1)).mockResolvedValue(shops(0));
  await open('/dashboard', 'User');
  expect(user.isOwner).toBe(true);
  act(() => TokenManager.setAccessToken(jwt('User', 'user-2')));
  await settle();
  expect(user.isOwner).toBe(false);
  expect(text()).toBe('LOGIN');
});
