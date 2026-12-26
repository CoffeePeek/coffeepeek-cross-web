// Synthetic browser fixture; no real user, database, or network API.
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { useLayoutEffect } from 'react';
import { AppRoutes } from '../src/routes/AppRoutes';
import WebSessionBoundary from '../src/components/WebSessionBoundary';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { queryClient } from '../src/lib/queryClient';
import '../index.css';

const accountId = 'synthetic-newsletter';
const username = 'Synthetic';
const email = 'synthetic@example.test';
localStorage.removeItem('coffeepeek:logged-out');
const payload = btoa(JSON.stringify({ sub: accountId, name: username, preferred_username: username, email,
  email_verified: 'true', exp: Math.floor(Date.now() / 1000) + 3600 }))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const accessToken = `e30.${payload}.synthetic`;
const wrapped = (data: unknown) => Response.json({ isSuccess: true, data });
const preferencePath = '/api/v1/me/notifications/newsletter';
const settingsPath = '/profile/newsletter';
let signedIn = false;
let activePath = '';
let navigateTo: (path: string) => void = () => {};
const writes: unknown[] = [];
const trace: string[] = [];
window.addEventListener("error", event => trace.push(event.message));
let reads = 0;
let releaseRefresh: () => void = () => {};
const delayedRefresh = new Promise<void>(resolve => { releaseRefresh = resolve; });

window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '');
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  trace.push(`${method} ${path}`);
  if (path === '/api/tokens' && method === 'POST') {
    signedIn = true;
    return wrapped({ accessToken });
  }
  if (path === '/api/tokens' && method === 'PUT') return signedIn
    ? wrapped({ accessToken }) : Response.json({ message: 'Refresh token is required' }, { status: 400 });
  if (path.toLowerCase().includes('/hubs/')) return new Response(null, { status: 503 });
  if (new Headers(init?.headers).get('Authorization') !== `Bearer ${accessToken}`) return new Response(null, { status: 401 });
  if (path === '/api/users/me' && method === 'GET') return wrapped({
    userName: username, email, createdAtUtc: '2026-12-01T08:00:00Z', about: null, avatarUrl: null, checkInCount: 0,
    addedShopsCount: 0, addedRoastersCount: 0,
    address: { slug: username.toLowerCase(), canonicalPath: '/users/synthetic', revision: 1, isAlias: false },
  });
  if (path === preferencePath && method === 'GET') {
    reads++;
    if (reads === 1) return Response.json({ enabled: true, status: 'pending_confirmation', revision: 'shown-r1' });
    await delayedRefresh;
    return Response.json({ enabled: true, status: 'pending_email_verification', revision: 'fresh-r2' });
  }
  if (path === preferencePath && method === 'PUT') {
    writes.push(JSON.parse(String(init?.body)));
    return Response.json({ message: 'Conflict' }, { status: 409 });
  }
  throw new Error(`Unexpected fixture request: ${method} ${path}`);
};

// Avoid requesting external Google code during the local login fixture.
window.google = { accounts: { id: { initialize: () => {}, renderButton: () => {} } } };

function RouteProbe() {
  const navigate = useNavigate();
  const route = useLocation();
  useLayoutEffect(() => {
    activePath = route.pathname;
    navigateTo = navigate;
  }, [navigate, route.pathname]);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <MemoryRouter initialEntries={['/privacy']}>
      <ThemeProvider>
        <RouteProbe />
        <WebSessionBoundary><AppRoutes /></WebSessionBoundary>
      </ThemeProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);

function button(label: string) {
  return [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === label);
}

async function until(predicate: () => boolean, failure: string) {
  for (let attempt = 0; attempt < 250; attempt++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(failure);
}

function fill(selector: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error('Missing input: ' + selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function verify() {
  const subscribe = 'Подписаться на новости';
  await until(() => !!document.querySelector(`a[href="${settingsPath}"]`), 'privacy does not link to newsletter settings');
  if (trace.length || button(subscribe)) throw new Error('public privacy restored a session or exposed a settings control');
  navigateTo(settingsPath);
  await until(() => !!document.querySelector('a[href="/login"]'), 'anonymous utility lacks sign-in link');
  if (reads || writes.length) throw new Error('anonymous utility read or wrote newsletter settings');
  document.querySelector<HTMLAnchorElement>('a[href="/login"]')?.click();
  await until(() => activePath === '/login' && !!document.querySelector('form input[type="password"]'), 'login form missing');
  fill('form input[type="email"]', email);
  fill('form input[type="password"]', 'synthetic-only-password');
  await until(() => document.querySelector<HTMLButtonElement>('form button[type="submit"]')?.disabled === false, 'login inputs did not update');
  document.querySelector<HTMLButtonElement>('form button[type="submit"]')?.click();
  await until(() => activePath === settingsPath && !!button(subscribe), 'login did not return to newsletter utility with the pending state');
  if (reads !== 1 || writes.length) throw new Error('opening the preference wrote to the server');
  button(subscribe)?.click();
  await until(() => reads === 2, 'conflict did not reload');
  if (button(subscribe)) throw new Error('stale action remains available during reload');
  if (JSON.stringify(writes) !== JSON.stringify([{ enabled: true, revision: 'shown-r1' }]))
    throw new Error('wrong revision or unexpected automatic replay');
  releaseRefresh();
  await until(() => !!button('Не получать новости') && document.body.textContent!.includes('Подтвердите адрес почты'), 'fresh verification state never rendered');
  if (button(subscribe) || writes.length !== 1 || Number(reads) !== 2)
    throw new Error('refresh reopened subscribe or replayed the mutation');
}

void verify().then(() => { document.getElementById('result')!.textContent = 'PASS: anonymous privacy, login return, initial GET-only, exact revision and 409 GET-only'; })
  .catch(error => { document.getElementById('result')!.textContent = `FAIL: ${error}; ${trace.join(" → ")}`; });
