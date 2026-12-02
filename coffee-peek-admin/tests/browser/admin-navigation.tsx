// Isolated acceptance fixture. Every API request is handled locally with synthetic data.
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from '../../src/components/layout/AppLayout';
import { ThemeProvider } from '../../src/contexts/ThemeContext';
import { UserProvider, useUser } from '../../src/contexts/UserContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import { TokenManager } from '../../src/api/core/httpClient';
import { LOGGED_OUT_KEY } from '../../src/api/core/interceptors';
import '../../src/index.css';

const params = new URLSearchParams(location.search);
const roleNames = { admin: 'Admin', moderator: 'Moderator', owner: 'Owner', user: 'User' } as const;
const requestedRole = params.get('role') || 'admin';
const role = Object.hasOwn(roleNames, requestedRole) ? requestedRole as keyof typeof roleNames : 'admin';
const accessToken = `e30.${btoa(JSON.stringify({ sub: `navigation-${role}`, email: 'navigation@example.test', roles: [roleNames[role]],
  exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`;
const requestedRoute = params.get('route') || '/dashboard';
const initialRoute = requestedRoute.startsWith('/') && !requestedRoute.startsWith('//') ? requestedRoute : '/dashboard';
let loggedOut = false;
const requests: string[] = [];
const json = (data: unknown) => Response.json({ success: true, isSuccess: true, data });
const page = (totalItems: number) => ({ items: [], totalItems, totalCount: totalItems, totalPages: totalItems ? 1 : 0, currentPage: 1, page: 1, pageSize: 1 });

window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '').toLowerCase();
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  requests.push(`${method} ${path}`);
  const output = document.querySelector('[data-testid="fixture-requests"]');
  if (output) output.textContent = JSON.stringify(requests);
  if (path === '/api/tokens') {
    if (method === 'DELETE') {
      loggedOut = true;
      return new Response(null, { status: 204 });
    }
    return loggedOut ? Response.json({ message: 'Unauthorized' }, { status: 401 }) : json({ accessToken });
  }
  if (path === '/api/moderationshops') return json({ ...page(11), moderationShops: [] });
  if (path === '/api/v1/moderation/check-ins/current') return json(page(7));
  if (path === '/api/shopchangerequests') return json(page(3));
  if (path === '/api/admin/import/stats') return json({ pending: 120, pendingDuplicates: 0, published: 0, skipped: 0, rejected: 0 });
  return json({ ...page(0), moderationShops: [], pending: 0, pendingDuplicates: 0 });
};
// Always exercise the real provider's refresh path, without reusing another fixture's session.
localStorage.removeItem(LOGGED_OUT_KEY);
TokenManager.clearTokens();
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

function Page() {
  const { pathname, search } = useLocation();
  const { user, isLoading } = useUser();
  return <section className="space-y-5">
    <output hidden data-testid="fixture-route">{pathname}{search}</output>
    <output hidden data-testid="fixture-session">{JSON.stringify({ role, roles: user?.roles, isLoading })}</output>
    <output hidden data-testid="fixture-requests">{JSON.stringify(requests)}</output>
    <div className="rounded-2xl border border-border-light bg-white p-5 dark:border-border-dark dark:bg-surface-dark sm:p-8">
      <p className="text-sm text-text-muted dark:text-stone-400">Рабочий раздел</p>
      <h2 className="mt-2 break-words font-display text-2xl font-semibold text-text-main dark:text-white">{pathname}</h2>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-text-muted dark:text-stone-400">Содержимое раздела появится здесь. Переходы в меню и элементы шапки работают как в админке.</p>
    </div>
    <p className="text-xs leading-relaxed text-text-muted dark:text-stone-400">Локальный предпросмотр навигации. Все данные тестовые, запросы к серверу отключены.</p>
  </section>;
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><ThemeProvider><UserProvider><ToastProvider>
    <MemoryRouter initialEntries={[initialRoute]}><Routes>
      <Route element={<AppLayout />}><Route path="*" element={<Page />} /></Route>
    </Routes></MemoryRouter>
  </ToastProvider></UserProvider></ThemeProvider></QueryClientProvider>,
);
