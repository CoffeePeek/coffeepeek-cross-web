jest.mock('../src/api/admin', () => ({
  getOverviewStats: jest.fn(), getUsersTimeseries: jest.fn(), getShopsTimeseries: jest.fn(),
  getShopsInsights: jest.fn(), getModerationInsights: jest.fn(),
  getModerationShops: jest.fn().mockResolvedValue({ data: { totalCount: 3 } }),
  getModerationCheckIns: jest.fn().mockResolvedValue({ data: { totalCount: 2 } }),
  getShopIssueReports: jest.fn().mockResolvedValue({ data: { totalItems: 0 } }),
  getAdminUsers: jest.fn(), getUserStats: jest.fn(), updateUserRole: jest.fn(),
  blockUser: jest.fn(), deleteAdminUser: jest.fn(), getUserSessions: jest.fn(),
  revokeUserSession: jest.fn(), revokeAllUserSessions: jest.fn(),
}));
jest.mock('../src/api/import', () => ({ getImportStats: jest.fn() }));
jest.mock('../src/api/checkInReports', () => ({ getCheckInReports: jest.fn().mockResolvedValue({ data: { totalCount: 0 } }) }));
jest.mock('../src/api/roasters', () => ({ getModerationRoasters: jest.fn().mockResolvedValue({ data: { totalCount: 0 } }) }));
jest.mock('../src/api/shopChangeRequests', () => ({ getShopChangeRequests: jest.fn().mockResolvedValue({ data: { totalItems: 0 } }) }));
jest.mock('../src/api/users', () => ({ getUserPublicProfile: jest.fn() }));
jest.mock('../src/api/auth', () => ({ googleLogin: jest.fn(), login: jest.fn() }));
jest.mock('../src/api/owner', () => ({ getOwnerShops: jest.fn() }));
jest.mock('../src/lib/googleIdentity', () => ({ getGoogleClientId: () => '', loadGoogleIdentity: jest.fn() }));
let mockRole = 'Moderator';
jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({
  user: { id: 'current-user', email: 'staff@example.com', roles: [mockRole] },
  isLoading: false, isAdmin: mockRole === 'Admin',
  isModerator: mockRole === 'Moderator' || mockRole === 'Admin', isOwner: mockRole === 'Owner',
}) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ isDark: false, toggleTheme: jest.fn() }) }));
jest.mock('../src/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }));
jest.mock('@/src/components/ui/DataTable', () => require('../src/components/ui/DataTable'), { virtual: true });
jest.mock('@/src/components/ui/Input', () => require('../src/components/ui/Input'), { virtual: true });

import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { JSDOM } from 'jsdom';
import * as api from '../src/api/admin';
import { getImportStats } from '../src/api/import';
import { getUserPublicProfile } from '../src/api/users';

const listedUser: api.AdminUser = {
  id: 'listed-user', userName: 'Coffee Lover', email: 'coffee@example.com', roles: ['User'],
  createdAtUtc: '2026-10-01T10:00:00Z', lastActiveAtUtc: null, checkInCount: 5, addedShopsCount: 2, isBlocked: false,
};
const overview: api.OverviewStats = {
  totalUsers: 42, usersRegisteredToday: 2, activeUsers: 40, blockedUsers: 1, deletedUsers: 1,
  dailyActiveUsers: 10, weeklyActiveUsers: 20, monthlyActiveUsers: 30, emailConfirmedUsers: 35, googleUsers: 10,
  appleUsers: 7, emailUsers: 25, otherAuthUsers: 0,
  retention: {
    asOfDateUtc: '2026-10-29',
    d1: { eligibleUsers: 40, returnedUsers: 10, ratePercent: 25 },
    d7: { eligibleUsers: 30, returnedUsers: 3, ratePercent: 10 },
    d30: { eligibleUsers: 20, returnedUsers: 1, ratePercent: 5 },
    afterRegistration: { eligibleUsers: 40, returnedUsers: 15, ratePercent: 37.5 },
  },
  totalCoffeeShops: 12, totalCheckIns: 100, pendingModerationShops: 3, pendingModerationCheckIns: 2,
  newCoffeeShopsToday: 1, newCheckInsToday: 4,
  import: { pending: 0, published: 0, rejected: 0, skipped: 0, inFeed: 0 },
  shopsAvailable: true, moderationAvailable: true,
};
let dom: JSDOM;
let client: QueryClient;
let root: ReturnType<typeof import('react-dom/client').createRoot>;

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = 'Moderator';
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost', pretendToBeVisual: true });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement, FormData: dom.window.FormData,
    Element: dom.window.Element, Node: dom.window.Node, NodeFilter: dom.window.NodeFilter, Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent, MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), IS_REACT_ACT_ENVIRONMENT: true,
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  const { createRoot } = require('react-dom/client');
  root = createRoot(document.getElementById('root')!);
  jest.mocked(api.getAdminUsers).mockImplementation(async (params) => ({
    data: { items: [listedUser], totalCount: 21, totalPages: 2, page: params?.page ?? 1, pageSize: 20 },
  } as never));
  jest.mocked(api.getUserStats).mockResolvedValue({ data: {
    totalUsers: 42, registeredToday: 2, activeUsers: 40, blockedUsers: 1, usersByRole: { User: 40 },
  } } as never);
  jest.mocked(api.getOverviewStats).mockResolvedValue({ data: overview } as never);
  jest.mocked(api.getUsersTimeseries).mockImplementation(async days => {
    const dates = Array.from({ length: days }, (_, index) => {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() - (days - index - 1));
      return date.toISOString().slice(0, 10);
    });
    const data: api.AdminUsersTimeseries = {
      days,
      newUsers: dates.map(date => ({ date, count: 2 })),
      dailyActiveUsers: dates.map((date, index) => ({ date, count: index === 0 ? 8 : index === days - 1 ? 4 : 0 })),
    };
    return { data } as never;
  });
  jest.mocked(api.getShopsTimeseries).mockResolvedValue({ data: { days: 30, newShops: [], newCheckIns: [] } } as never);
  jest.mocked(api.getShopsInsights).mockResolvedValue({ data: {
    ratings: { totalCheckIns: 100, averageRating: 4.5, averagePlace: 4, averageService: 5, averageCoffee: 4.5, distribution: [] },
    topShopsByCheckIns30Days: [{ shopId: 'shop-id', name: 'Test Coffee', count: 10 }],
    coverage: { totalShops: 12, averageCompletenessPercent: 65.25, shopsWithCheckIns: 5, shopsWithoutCheckIns: 7 },
    downloads: { total: 100, last30Days: 20, byChannel: [], topCountries30Days: [] },
  } } as never);
  jest.mocked(api.getModerationInsights).mockResolvedValue({ data: {
    queues: [{ queue: 'shops', pending: 3, oldestPendingHours: 2 }], oldestPendingHours: 2,
    topModerators30Days: [{ moderatorUserId: 'moderator-id', total: 5, approved: 4, rejected: 1 }],
  } } as never);
  jest.mocked(getUserPublicProfile).mockResolvedValue({ data: { userName: 'Test Moderator' } } as never);
  jest.mocked(getImportStats).mockResolvedValue({ data: { pending: 0, pendingDuplicates: 0 } } as never);
  jest.mocked(api.getUserSessions).mockResolvedValue({ data: [{
    id: 'session-id', deviceName: 'Test Browser', isRevoked: false,
    expiryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  }] } as never);
  // JSDOM does not implement the browser Popover API used by the actions menu.
  (dom.window.HTMLElement.prototype as HTMLElement).hidePopover = () => {};
});

afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  dom.window.close();
});

async function settle() {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
}

async function mount(path: string) {
  const { AppRoutes } = require('../src/routes/AppRoutes');
  await act(async () => root.render(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, { initialEntries: [path] }, createElement(AppRoutes)))));
  // Lazy routes and the queries they mount resolve in separate render cycles.
  for (let i = 0; i < 4; i++) await settle();
}

function button(text: string, scope: ParentNode = document): HTMLButtonElement {
  const result = [...scope.querySelectorAll('button')].find(node => node.textContent === text);
  expect(result).toBeDefined();
  return result!;
}

async function expandDetail(title: string) {
  const summary = [...document.querySelectorAll('main summary')].find(node => node.textContent?.includes(title));
  expect(summary).toBeDefined();
  await act(async () => (summary as HTMLElement).click());
  await settle();
}

function expectNoPrivilegedRequests() {
  for (const request of [api.updateUserRole, api.blockUser, api.deleteAdminUser,
    api.getUserSessions, api.revokeUserSession, api.revokeAllUserSessions]) {
    expect(request).not.toHaveBeenCalled();
  }
}

test.each(['Moderator', 'Admin'])('%s can navigate to the complete dashboard and load every statistics section', async role => {
  mockRole = role;
  await mount('/dashboard');
  expect(document.querySelector('nav a[href="/dashboard"]')).not.toBeNull();
  expect(document.querySelector('nav a[href="/shops"]')!.textContent).toContain('3');
  await act(async () => button('Пользователи и доступ').click());
  expect(document.querySelector('nav a[href="/users"]')).not.toBeNull();
  expect(api.getOverviewStats).toHaveBeenCalled();
  expect(api.getUsersTimeseries).toHaveBeenCalledWith(30);
  expect(api.getShopsTimeseries).toHaveBeenCalledWith(30);
  expect(api.getShopsInsights).toHaveBeenCalled();
  expect(api.getModerationInsights).toHaveBeenCalled();
  expect(document.querySelectorAll('main details[open]')).toHaveLength(0);
  expect(getUserPublicProfile).not.toHaveBeenCalled();
  for (const title of ['Активность по дням', 'Регистрация и возвращаемость', 'Рейтинги, охват и топ кофеен', 'Загрузки приложения', 'Работа модераторов']) {
    await expandDetail(title);
  }
  expect(document.querySelector('main a[href="/published-shops"]') !== null).toBe(role === 'Admin');
  expect(document.querySelector('main a[href="/published-shops/shop-id"]') !== null).toBe(role === 'Admin');
  for (const text of ['Аудитория', 'Динамика', 'Требуют модерации', 'Средний рейтинг', 'Test Coffee', 'Всего загрузок: 100', 'Test Moderator',
    'Способы регистрации', 'Google', 'Apple', 'Почта и пароль', 'Retention D1', 'Retention D7', 'Retention D30',
    '15 из 40 пользователей', 'Заполненность и охват кофеен', '65,25%', 'С чекинами', 'Без чекинов']) {
    expect(document.querySelector('main')!.textContent).toContain(text);
  }
  for (const days of [7, 90]) {
    await act(async () => button(`${days} дн`).click());
    await settle();
    expect(api.getUsersTimeseries).toHaveBeenLastCalledWith(days);
    expect(api.getShopsTimeseries).toHaveBeenLastCalledWith(days);
    const dau = document.querySelector('[role="slider"][aria-label="DAU: по дням"]');
    expect(dau?.getAttribute('aria-valuemax')).toBe(String(days - 1));
  }
  expectNoPrivilegedRequests();
});

test('dashboard plots calendar DAU separately, includes zero days and marks today as incomplete without summing users', async () => {
  await mount('/dashboard');
  await expandDetail('Активность по дням');
  const dau = document.querySelector<HTMLElement>('[role="slider"][aria-label="DAU: по дням"]');
  expect(dau).not.toBeNull();
  expect(dau!.getAttribute('aria-valuemax')).toBe('29');
  await act(async () => dau!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Home', bubbles: true })));
  expect(dau!.getAttribute('aria-valuetext')).toMatch(/: 8$/);
  await act(async () => dau!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
  expect(dau!.getAttribute('aria-valuetext')).toMatch(/: 0$/);
  await act(async () => dau!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'End', bubbles: true })));
  const today = new Date().toISOString().slice(0, 10);
  expect(dau!.getAttribute('aria-valuetext')).toMatch(/: 4$/);
  expect(dau!.parentElement!.textContent).not.toContain('за период');
  expect(document.querySelector('[role="slider"][aria-label="Пользователи: по дням"]')).not.toBeNull();
  expect(document.querySelector('main')!.textContent).toContain('Сегодня — неполный день.');
  const dateLabel = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${today}T00:00:00Z`));
  expect(dau!.getAttribute('aria-valuetext')).toContain(dateLabel);
});

test('a failed users timeseries request leaves shop charts available and does not display zero DAU', async () => {
  jest.mocked(api.getUsersTimeseries).mockRejectedValue(new Error('Service unavailable'));
  await mount('/dashboard');
  await expandDetail('Активность по дням');
  expect(document.querySelector('[role="slider"][aria-label="DAU: по дням"]')).toBeNull();
  expect(document.querySelector('[role="slider"][aria-label="Пользователи: по дням"]')).toBeNull();
  expect(document.querySelector('section[aria-label="Кофейни"]')!.textContent).toContain('Нет данных за период');
  expect(document.querySelector('main')!.textContent).toContain('Данные недоступны');
});

test('moderator opens the users route, searches, filters and paginates without any privileged controls or requests', async () => {
  await mount('/dashboard');
  await act(async () => button('Пользователи и доступ').click());
  await act(async () => (document.querySelector('nav a[href="/users"]') as HTMLAnchorElement).click());
  await settle();
  await settle();
  expect(document.querySelector('main h2')!.textContent).toContain('Пользователи');
  expect(api.getUserStats).toHaveBeenCalled();
  expect(document.querySelector('main')!.textContent).toContain('Только чтение');
  expect(document.querySelector('table[aria-label="Пользователи"]')!.textContent).toContain('Coffee Lover');
  expect(document.querySelector('table[aria-label="Пользователи"] [aria-label^="Действия:"]')).toBeNull();
  await act(async () => (document.querySelector('[aria-label="Следующая страница"]') as HTMLButtonElement).click());
  await settle();
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 20, search: undefined, role: undefined }));
  await act(async () => button('Admin', document.querySelector('main')!).click());
  await settle();
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 20, search: undefined, role: 'Admin' }));
  await act(async () => {
    const input = document.querySelector('input[placeholder="Email или имя"]')!;
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, 'coffee');
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await act(async () => document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 20, search: 'coffee', role: 'Admin' }));
  await act(async () => (document.querySelector('[aria-label="Профиль: Coffee Lover"]') as HTMLButtonElement).click());
  const profile = document.querySelector('[role="dialog"]')!;
  expect(profile.textContent).toContain('Профиль пользователя');
  expect(profile.textContent).toContain('coffee@example.com');
  expect(profile.querySelector('#user-sessions-listed-user')).toBeNull();
  expectNoPrivilegedRequests();
});

test('admin retains all user controls and session access; changing to moderator unmounts the sessions panel', async () => {
  mockRole = 'Admin';
  await mount('/users');
  const row = document.querySelector('table[aria-label="Пользователи"] tbody > tr')!;
  expect(row.querySelector('button[aria-label="Действия: Coffee Lover"]')).not.toBeNull();
  const actions = row.querySelector('[role="menu"]')!;
  for (const label of ['Отправить уведомление', 'Сессии', 'Изменить роль', 'Оборвать все сессии', 'Заблокировать', 'Удалить пользователя']) {
    expect(button(label, actions)).toBeDefined();
  }
  expect(api.getUserSessions).not.toHaveBeenCalled();
  const profileButton = row.querySelector<HTMLButtonElement>('[aria-label="Профиль: Coffee Lover"]')!;
  await act(async () => { profileButton.focus(); profileButton.click(); });
  await settle();
  const profile = document.querySelector('[role="dialog"]')!;
  expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  expect(profile.textContent).toContain('coffee@example.com');
  expect(profile.querySelector('#user-sessions-listed-user')?.textContent).toContain('Test Browser');
  expect(document.activeElement?.textContent).toBe('Профиль пользователя');
  await act(async () => button('Закрыть', profile).click());
  await settle();
  expect(document.activeElement).toBe(profileButton);

  await act(async () => button('Сессии', actions).click());
  await settle();
  expect(api.getUserSessions).toHaveBeenCalledWith(listedUser.id);
  expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Профиль пользователя');
  expect(document.activeElement?.id).toBe('user-sessions-title-listed-user');
  expect(document.querySelector('#user-sessions-listed-user')!.textContent).toContain('Действует');
  expect(button('Отозвать все')).toBeDefined();
  mockRole = 'Moderator';
  const { AppRoutes } = require('../src/routes/AppRoutes');
  await act(async () => root.render(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, { initialEntries: ['/users'] }, createElement(AppRoutes)))));
  expect(document.querySelector('#user-sessions-listed-user')).toBeNull();
  expect(document.querySelector('table[aria-label="Пользователи"] [aria-label^="Действия:"]')).toBeNull();
  jest.mocked(api.getUserSessions).mockClear();
  await act(async () => { await client.invalidateQueries({ queryKey: ['admin', 'users'] }); });
  await settle();
  expectNoPrivilegedRequests();
});

test('an expired session is not shown as active, while the account remains available for login', async () => {
  mockRole = 'Admin';
  jest.mocked(api.getUserSessions).mockResolvedValue({ data: [{
    id: 'expired-session', deviceName: 'Old Browser', isRevoked: false,
    expiryDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  }] } as never);
  await mount('/users');
  const row = document.querySelector('table[aria-label="Пользователи"] tbody > tr')!;
  expect(row.textContent).toContain('Доступен');
  await act(async () => button('Сессии', row.querySelector('[role="menu"]')!).click());
  await settle();
  const panel = document.querySelector('#user-sessions-listed-user')!;
  expect(panel.textContent).toContain('Истекла');
  expect(button('Отозвать все', panel).disabled).toBe(true);
  expect([...panel.querySelectorAll('button')].some((action) => action.textContent === 'Отозвать')).toBe(false);
});

test('Owner cannot open users or load dashboard statistics', async () => {
  mockRole = 'Owner';
  await mount('/users');
  expect(document.querySelector('main')!.textContent).toContain('Добро пожаловать');
  expect(document.querySelector('nav a[href="/users"]')).toBeNull();
  for (const request of [api.getOverviewStats, api.getUsersTimeseries, api.getShopsTimeseries,
    api.getShopsInsights, api.getModerationInsights, api.getAdminUsers, api.getUserStats]) {
    expect(request).not.toHaveBeenCalled();
  }
  expectNoPrivilegedRequests();
});

test('non-staff User is blocked from protected admin routes and redirected to login', async () => {
  mockRole = 'User';
  await mount('/users');
  expect(document.querySelector('main')).toBeNull();
  expect(document.querySelector('nav a[href="/users"]')).toBeNull();
  expect(document.querySelector('#admin-email')).not.toBeNull();
  for (const request of [api.getOverviewStats, api.getUsersTimeseries, api.getShopsTimeseries,
    api.getShopsInsights, api.getModerationInsights, api.getAdminUsers, api.getUserStats]) {
    expect(request).not.toHaveBeenCalled();
  }
  expectNoPrivilegedRequests();
});

test('user metrics preserve the server order and all list criteria while sorting and changing periods', async () => {
  const activity = { homeCheckIns: 3, shopCheckIns: 8, addedShops: 2, addedRoasters: 1, edits: 5 };
  jest.mocked(api.getAdminUsers).mockImplementation(async params => ({ data: {
    items: [{ ...listedUser, id: 'first', userName: 'First from server', activity: { ...activity, homeCheckIns: 1 } },
      { ...listedUser, id: 'second', userName: 'Second from server', activity }],
    totalCount: 41, totalPages: 3, page: params.page, pageSize: 20,
  } } as never));
  await mount('/users?page=2&period=week&sortBy=homeCheckIns&sortDirection=asc&role=User&activity=Last7Days&search=coffee');
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, period: 'week', sortBy: 'homeCheckIns', sortDirection: 'asc', role: 'User', activity: 'Last7Days', search: 'coffee' }));
  expect([...document.querySelectorAll('table[aria-label="Пользователи"] tbody > tr button[aria-label^="Профиль:"]')].map(button => button.textContent)).toEqual(['First from server', 'Second from server']);
  expect(document.querySelector('[aria-label="Домашние чекины: 1"]')).not.toBeNull();
  expect(document.querySelector('[aria-label="Добавленные обжарщики: 1"]')).not.toBeNull();
  const choose = async (label: string, value: string) => {
    await act(async () => {
      const field = document.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      field.value = value;
      field.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    });
    await settle();
  };
  const sortByHeader = async (label: string) => {
    await act(async () => document.querySelector<HTMLButtonElement>(`thead button[aria-label^="${label}:"]`)!.click());
    await settle();
    expect(document.querySelectorAll('th[aria-sort]')).toHaveLength(1);
  };
  expect(document.querySelector('select[aria-label="Сортировать пользователей по"]')).toBeNull();
  expect(document.querySelector('select[aria-label="Порядок сортировки пользователей"]')).toBeNull();
  expect(document.querySelector('th[aria-sort="ascending"]')!.textContent).toBe('Домашние чекины');
  for (const [sortBy, label] of [['shopCheckIns', 'Чекины в кофейнях'], ['addedShops', 'Добавленные кофейни'], ['addedRoasters', 'Добавленные обжарщики'], ['edits', 'Правки']]) {
    await sortByHeader(label);
    expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, period: 'week', sortBy, sortDirection: 'desc', role: 'User', activity: 'Last7Days', search: 'coffee' }));
    expect(document.querySelector('th[aria-sort="descending"]')!.textContent).toBe(label);
  }
  await sortByHeader('Правки');
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'edits', sortDirection: 'asc' }));
  await act(async () => (document.querySelector('[aria-label="Следующая страница"]') as HTMLButtonElement).click());
  await settle();
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, sortBy: 'edits', period: 'week', sortDirection: 'asc' }));
  await choose('Период действий', 'month');
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sortBy: 'edits', period: 'month', sortDirection: 'asc' }));
  await sortByHeader('Правки');
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sortBy: 'edits', period: 'month', sortDirection: 'desc' }));
  await sortByHeader('Регистрация');
  expect(api.getAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sortBy: 'createdAtUtc', period: 'month', sortDirection: 'desc', role: 'User', activity: 'Last7Days', search: 'coffee' }));
  await act(async () => (document.querySelector('[aria-label="Профиль: First from server"]') as HTMLButtonElement).click());
  expect(document.querySelector('[role="dialog"]')!.textContent).toContain('Текущий месяц');
  expect(document.querySelector('[role="dialog"] [aria-label="Правки: 5"]')).not.toBeNull();
  expectNoPrivilegedRequests();
});

test('old responses show missing activity without presenting cached lifetime totals as period statistics', async () => {
  await mount('/users?period=week');
  expect(document.querySelector('main')!.textContent).toContain('Статистика действий недоступна');
  const stats = document.querySelectorAll('table[aria-label="Пользователи"] tbody td[aria-label]');
  expect([...stats].map(node => node.textContent)).toEqual(['—', '—', '—', '—', '—']);
});

test('retired leaderboard bookmark redirects to users without a ranking navigation entry', async () => {
  await mount('/leaderboard');
  expect(document.querySelector('main h2')!.textContent).toBe('Пользователи');
  expect(document.querySelector('nav a[href="/leaderboard"]')).toBeNull();
  expect(document.querySelector('main')!.textContent).not.toContain('балл');
  expect(api.getAdminUsers).toHaveBeenCalled();
});
