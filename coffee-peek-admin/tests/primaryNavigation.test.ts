jest.mock('../src/contexts/UserContext', () => ({ useUser: jest.fn() }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ isDark: false, toggleTheme: jest.fn() }) }));
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: { pending: 120 } }),
}));

import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { JSDOM } from 'jsdom';
import { Header } from '../src/components/layout/Header';
import { Sidebar } from '../src/components/layout/Sidebar';
import { useUser } from '../src/contexts/UserContext';

type Role = 'Admin' | 'Moderator' | 'Owner' | 'User';
const primaryPaths = ['/dashboard', '/shops', '/check-ins', '/published-shops', '/users'];

function setRole(role: Role) {
  jest.mocked(useUser).mockReturnValue({
    user: { id: 'preview', email: 'preview@example.test', roles: [role] },
    isAdmin: role === 'Admin',
    isModerator: role === 'Admin' || role === 'Moderator',
    isOwner: role === 'Owner',
    logout: jest.fn(),
  } as never);
}

function render(element: ReactElement, route = '/dashboard') {
  return JSDOM.fragment(renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [route] }, element)));
}

function header(route = '/dashboard', moderationBadges: Record<string, number> = {}) {
  return render(createElement(Header, {
    title: 'Текущая страница', onToggleSidebar: jest.fn(), sidebarExpanded: true, moderationBadges,
  }), route);
}

function sidebar() {
  // Collapsed navigation exposes every section, independently of expansion state.
  return render(createElement(Sidebar, {
    collapsed: true, mobileOpen: false, isDesktop: true,
    onNavigate: jest.fn(), onToggle: jest.fn(), moderationBadges: { '/shops': 11, '/check-ins': 7 },
  }));
}

beforeEach(() => {
  jest.clearAllMocks();
  setRole('Admin');
});

test('admin header presents the five frequent destinations in the requested order', () => {
  const links = [...header().querySelectorAll('nav a')];
  expect(links.map(link => link.getAttribute('href'))).toEqual(primaryPaths);
  expect(links.map(link => link.getAttribute('aria-label'))).toEqual([
    'Обзор', 'Заявки кофеен', 'Чекины', 'Кофейни', 'Пользователи',
  ]);
});

test('moderator navigation retains moderation and users without exposing the admin cafe catalog', () => {
  setRole('Moderator');
  expect([...header().querySelectorAll('nav a')].map(link => link.getAttribute('href'))).toEqual([
    '/dashboard', '/shops', '/check-ins', '/users',
  ]);
});

test.each(['Owner', 'User'] as Role[])('%s sees only overview in the frequent navigation', role => {
  setRole(role);
  expect([...header().querySelectorAll('nav a')].map(link => link.getAttribute('href'))).toEqual(['/dashboard']);
});

test.each([
  ['/shops/pending-shop', '/shops'],
  ['/published-shops/published-shop', '/published-shops'],
  ['/users/user-id', '/users'],
])('detail route %s keeps its parent destination current', (route, parent) => {
  const active = [...header(route).querySelectorAll('nav a[aria-current="page"]')];
  expect(active.map(link => link.getAttribute('href'))).toEqual([parent]);
});

test('similar route names do not activate an unrelated frequent destination', () => {
  expect(header('/shop-reports').querySelector('nav a[aria-current="page"]')).toBeNull();
});

test('queue badges show compact counts while preserving the full accessible count', () => {
  const nav = header('/dashboard', { '/shops': 11, '/check-ins': 120 });
  const shops = nav.querySelector('a[href="/shops"]')!;
  const checkIns = nav.querySelector('a[href="/check-ins"]')!;
  expect(shops.textContent).toContain('11');
  expect(shops.getAttribute('aria-label')).toContain('11');
  expect(checkIns.textContent).toContain('99+');
  expect(checkIns.getAttribute('aria-label')).toContain('120');
  expect(checkIns.getAttribute('title')).toContain('120');
  expect(nav.querySelector('a[href="/users"]')?.textContent).toBe('Пользователи');
});

test('admin sidebar keeps the five frequent destinations alongside the remaining tools', () => {
  const nav = sidebar();
  for (const path of [...primaryPaths, '/shop-change-requests', '/roasters', '/check-in-reports', '/shop-reports',
    '/coffees', '/editorial-collections', '/catalogs', '/ownership-claims', '/coffee-import']) {
    expect(nav.querySelector(`nav a[href="${path}"]`)).not.toBeNull();
  }
});

test('moderator sidebar keeps moderation and users without exposing admin-only tools', () => {
  setRole('Moderator');
  const nav = sidebar();
  for (const path of ['/dashboard', '/shops', '/check-ins', '/users', '/coffees']) {
    expect(nav.querySelector(`nav a[href="${path}"]`)).not.toBeNull();
  }
  for (const path of ['/published-shops', '/catalogs', '/ownership-claims', '/check-in-reports']) {
    expect(nav.querySelector(`nav a[href="${path}"]`)).toBeNull();
  }
});

test('owner sidebar keeps overview, public cafe browsing, the map and owned cafes', () => {
  setRole('Owner');
  const nav = sidebar();
  for (const path of ['/dashboard', '/my-shops']) {
    expect(nav.querySelector(`nav a[href="${path}"]`)).not.toBeNull();
  }
  for (const path of ['https://coffeepeek.by/search', 'https://coffeepeek.by/map']) {
    const link = nav.querySelector(`nav a[href="${path}"]`);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  }
  for (const path of ['/published-shops', '/shops', '/check-ins', '/users', '/coffee-shops', '/map']) {
    expect(nav.querySelector(`nav a[href="${path}"]`)).toBeNull();
  }
});
