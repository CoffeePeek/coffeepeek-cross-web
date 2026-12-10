jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: jest.fn(() => ({ theme: 'dark' })) }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: jest.fn() }));
jest.mock('../src/components/ThemeToggle', () => ({ __esModule: true, default: () => null }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useTheme } from '../src/contexts/ThemeContext';
import { useUser } from '../src/contexts/UserContext';
import Header from '../src/components/Header';

const render = (route = '/') =>
  renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [route] }, React.createElement(Header)));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useTheme).mockReturnValue({ theme: 'dark' } as never);
});

test('header keeps the home wordmark, HIG discovery tabs, mobile menu button, and application popup without account controls', () => {
  const html = render('/search');
  expect(html).toContain('aria-label="Основные разделы"');
  expect(html).toContain('href="/"');
  expect(html).toContain('href="/search"');
  expect(html).toContain('href="/picks"');
  expect(html).toContain('href="/map"');
  expect(html).toContain('aria-current="page"');
  expect(html).toContain('Приложение');
  expect(html).toContain('aria-label="Открыть меню"');
  expect(html).toContain('aria-controls="mobile-nav-dialog"');
  for (const href of ['/feed', '/coffees', '/profile', '/settings', '/login', '/register']) {
    expect(html).not.toContain(`href="${href}`);
  }
  expect(html).not.toContain('Выбрать город');
  expect(html).not.toContain('Регистрация');
  expect(html).not.toContain('Войти');
  expect(html).not.toContain('Выйти');
  expect(useUser).not.toHaveBeenCalled();
});

test('the application button announces its dialog and starts closed', () => {
  const html = render();
  const toggle = html.match(/<button\b[^>]*aria-controls="app-download-dialog"[^>]*>/)?.[0];
  expect(toggle).toContain('aria-haspopup="dialog"');
  expect(toggle).toContain('aria-expanded="false"');
});

test('the visible wordmark links home in the light theme on any route', () => {
  jest.mocked(useTheme).mockReturnValue({ theme: 'light' } as never);
  const html = render('/');
  const home = html.match(/<a\b[^>]*aria-label="CoffeePeek"[^>]*>/)?.[0];
  expect(home).toContain('href="/"');
  expect(html).toContain('Coffee<span class="text-primary">Peek</span>');
  expect(html).not.toContain('hidden text-base');
  expect(html).toContain('bg-[#FAFAF9]/90');
  expect(render('/coffee-shops/fixture-shop')).toContain('aria-label="CoffeePeek"');
});
