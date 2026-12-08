// Isolated acceptance fixture. Every API response is local and synthetic.
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { UsersPage } from '../../src/pages/UsersPage';
import { UserProvider } from '../../src/contexts/UserContext';
import { ThemeProvider } from '../../src/contexts/ThemeContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import { TokenManager } from '../../src/api/core/httpClient';
import { LOGGED_OUT_KEY } from '../../src/api/core/interceptors';
import '../../src/index.css';

const options = new URLSearchParams(location.search);
const role = options.get('role') === 'moderator' ? 'Moderator' : 'Admin';
const accessToken = `e30.${btoa(JSON.stringify({ sub: '00000000-0000-4000-8000-000000000001', email: 'fixture@example.test', roles: [role], exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`;
const requests: string[] = [];
Object.assign(window, { __userActivityFixture: { requests } });
const json = (data: unknown) => Response.json({ success: true, isSuccess: true, data });
const users = Array.from({ length: 41 }, (_, index) => ({
  id: `00000000-0000-4000-8000-${String(index + 10).padStart(12, '0')}`,
  userName: index === 0 ? 'ПользовательСОченьДлиннымИменемБезПробеловДляПроверки' : `Любитель кофе ${index + 1}`,
  email: `coffee-${index + 1}@example.test`, roles: ['User'], about: index === 0 ? 'Готовлю кофе дома и пробую новые кофейни.' : null,
  createdAtUtc: new Date(Date.UTC(2026, 9, index + 1)).toISOString(), lastActiveAtUtc: '2026-12-08T10:00:00Z',
  checkInCount: 999, addedShopsCount: 999, isBlocked: false,
  activity: { homeCheckIns: index * 2, shopCheckIns: 40 - index, addedShops: index % 8, addedRoasters: index % 4, edits: index * 3 },
}));

window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '').toLowerCase();
  requests.push(`${init?.method || 'GET'} ${path}${url.search}`);
  if (path === '/api/tokens') return json({ accessToken });
  if (path === '/api/admin/users/stats') return json({ totalUsers: 41, activeUsers: 41, blockedUsers: 0, registeredToday: 0, usersByRole: { User: 41 } });
  if (path === '/api/admin/users') {
    if (options.has('error')) return Response.json({ message: 'Статистика временно недоступна' }, { status: 503 });
    const period = url.searchParams.get('period') || 'all';
    const sortBy = url.searchParams.get('sortBy') || 'createdAtUtc';
    const direction = url.searchParams.get('sortDirection') === 'asc' ? 1 : -1;
    const page = Number(url.searchParams.get('page') || 1);
    const multiplier = period === 'week' ? 1 : period === 'month' ? 2 : 3;
    const rows = users.map(user => ({ ...user, activity: options.has('missing') ? undefined : Object.fromEntries(Object.entries(user.activity).map(([key, count]) => [key, count * multiplier])) }));
    rows.sort((a, b) => {
      const left = sortBy === 'createdAtUtc' ? Date.parse(a.createdAtUtc) : a.activity?.[sortBy] ?? 0;
      const right = sortBy === 'createdAtUtc' ? Date.parse(b.createdAtUtc) : b.activity?.[sortBy] ?? 0;
      return (left - right) * direction || a.id.localeCompare(b.id);
    });
    return json({ items: rows.slice((page - 1) * 20, page * 20), totalItems: rows.length, totalPages: 3, currentPage: page, pageSize: 20,
      activityPeriod: { period, startsAtUtc: period === 'all' ? null : '2026-12-06T21:00:00Z', endsAtUtc: period === 'all' ? null : '2026-12-13T21:00:00Z', timeZone: 'Europe/Minsk', asOfUtc: '2026-12-08T10:00:00Z' } });
  }
  return json([]);
};
localStorage.removeItem(LOGGED_OUT_KEY);
TokenManager.clearTokens();
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><ThemeProvider><UserProvider><ToastProvider>
  <MemoryRouter initialEntries={['/users']}><main className="min-h-screen bg-stone-50 p-3 text-text-main dark:bg-stone-950 sm:p-6"><UsersPage /></main></MemoryRouter>
</ToastProvider></UserProvider></ThemeProvider></QueryClientProvider>);
