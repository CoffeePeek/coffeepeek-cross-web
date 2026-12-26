jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: jest.fn(() => ({ theme: 'dark' })) }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: jest.fn() }));
jest.mock('../src/components/mobile-app/AppDownloadButton', () => ({ __esModule: true, default: () => null }));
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

test('the header links the main pages and the application popup without account controls', () => {
  const html = render('/cities/minsk');
  expect(html).toMatch(/<nav id="site-menu" aria-label="Разделы сайта">/);
  for (const href of ['/', '/map', '/picks', '/roasters', '/business']) expect(html).toContain(`href="${href}"`);
  expect(html).toMatch(/<a aria-current="page"[^>]*href="\/search"/);
  expect(html.match(/aria-current/g)).toHaveLength(1);
  expect(html).toContain('скачать');
  expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="site-menu"[^>]*aria-label="Открыть меню"/);
  for (const href of ['/feed', '/coffees', '/profile', '/settings', '/login', '/register', '#feed']) {
    expect(html).not.toContain(`href="${href}`);
  }
  for (const text of ['Выбрать город', 'Регистрация', 'Войти', 'Выйти']) expect(html).not.toContain(text);
  expect(useUser).not.toHaveBeenCalled();
});

test('over a hero the bar starts hidden and also links the sections of that page', () => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(Header, { hero: React.createRef<HTMLElement>() })));
  expect(html).toContain('is-over-hero');
  expect(html).not.toContain('is-shown');
  for (const href of ['/search', '/map', '/picks', '/roasters', '#feed', '#about', '#faq', '/business']) expect(html).toContain(`href="${href}"`);
});

test('the application button announces its dialog and starts closed', () => {
  const html = render();
  const toggle = html.match(/<button\b[^>]*aria-controls="app-download-dialog"[^>]*>/)?.[0];
  expect(toggle).toContain('aria-haspopup="dialog"');
  expect(toggle).toContain('aria-expanded="false"');
});

test('the wordmark links home on any route', () => {
  for (const route of ['/', '/coffee-shops/fixture-shop']) {
    const html = render(route);
    expect(html.match(/<a\b[^>]*aria-label="CoffeePeek"[^>]*>/)?.[0]).toContain('href="/"');
    expect(html.replace(/<[^>]+>/g, '')).toContain('coffeepeek.');
  }
});
