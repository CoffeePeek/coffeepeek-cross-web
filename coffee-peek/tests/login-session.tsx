// Isolated acceptance fixture. Every API request is handled locally with synthetic data.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { Link, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { UserProvider, useUser } from '../src/contexts/UserContext';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import UsernameSessionGate from '../src/components/UsernameSessionGate';
import LoginPage from '../src/pages/LoginPage';
import { queryClient } from '../src/lib/queryClient';
import '../index.css';

const sessionKey = 'coffeepeek-login-browser-fixture';
const email = 'preview@example.test';
const username = 'Кофе_123';
const accountId = 'account-a';
const requests: string[] = [];
const encode = (value: object) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const token = () => `e30.${encode({ sub: accountId, name: username, preferred_username: username, email,
  email_verified: 'true', exp: Math.floor(Date.now() / 1000) + 3600 })}.fixture`;
const accessToken = token();
const response = (data: unknown) => Response.json({ isSuccess: true, data });
window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '');
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  requests.push(`${method} ${path}`);
  const output = document.getElementById('fixture-requests');
  if (output) output.textContent = requests.join(' → ');
  if (path === '/api/tokens' && method === 'POST') {
    sessionStorage.setItem(sessionKey, 'signed-in');
    return response({ accessToken });
  }
  if (path === '/api/tokens' && method === 'PUT') {
    return sessionStorage.getItem(sessionKey) === 'signed-in'
      ? response({ accessToken })
      : Response.json({ message: 'Refresh token is required' }, { status: 400 });
  }
  if (path === '/api/tokens' && method === 'DELETE') {
    sessionStorage.removeItem(sessionKey);
    return new Response(null, { status: 204 });
  }
  if (path === '/api/users/me' && method === 'GET') {
    if (new Headers(init?.headers).get('Authorization') !== `Bearer ${accessToken}`) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 });
    }
    // Matches UserProfileResponse: account identity is not part of this DTO.
    return response({ userName: username, email, createdAtUtc: '2026-12-01T08:00:00Z', about: 'Тестовый профиль',
      avatarUrl: null, checkInCount: 0, addedShopsCount: 0, addedRoastersCount: 0,
      address: { slug: 'coffee-123', canonicalPath: '/users/coffee-123', revision: 1, isAlias: false } });
  }
  throw new Error(`Unexpected fixture request: ${method} ${path}`);
};
// Avoid loading Google's remote script when local env has a client ID configured.
window.google = { accounts: { id: { initialize: () => {}, renderButton: () => {} } } };

function Account() {
  const { user, usernameSession, logout } = useUser();
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: '/account' } }} />;
  return <main className="flex min-h-[100dvh] items-center justify-center bg-[#1A1412] px-5 text-white">
    <section className="w-full max-w-[460px] rounded-3xl border border-[#3D2F28] bg-[#2D241F] p-8">
      <h1 className="text-2xl font-bold">Вход выполнен</h1>
      <p className="mt-4">Профиль: <strong>{user.userName}</strong></p>
      <p className="mt-2">Аккаунт: <strong>{user.id}</strong></p>
      <p className="mt-2">Состояние сессии: <strong>{usernameSession.status}</strong></p>
      <p className="mt-4 text-sm text-[#A39E93]">GET /me не содержит userCredentialId или id. Публичный slug отличается от идентификатора аккаунта.</p>
      <button type="button" className="mt-6 min-h-12 w-full rounded-full bg-[#EAB308] font-bold text-[#1A1412]" onClick={() => { void logout(); }}>Выйти из аккаунта</button>
      <Link to="/login" className="mt-4 block text-center text-sm underline">К форме входа</Link>
    </section>
  </main>;
}

const signedIn = sessionStorage.getItem(sessionKey) === 'signed-in';
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[{ pathname: signedIn ? '/account' : '/login', state: { from: { pathname: '/account' } } }]}>
    <ThemeProvider><UserProvider><UsernameSessionGate><Routes>
      <Route path="/login" element={<LoginPage />} /><Route path="/account" element={<Account />} />
    </Routes></UsernameSessionGate></UserProvider></ThemeProvider>
    <aside className="fixed bottom-2 left-2 z-50 max-w-[calc(100%-1rem)] rounded bg-black/80 p-2 text-[10px] text-white" aria-label="Тестовые данные">
      Только локальная проверка. Email: {email}; пароль: local-test-only.
      <output id="fixture-requests" className="block" />
    </aside>
  </MemoryRouter></QueryClientProvider>,
);
