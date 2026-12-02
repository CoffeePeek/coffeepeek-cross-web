jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: jest.fn(() => ({ theme: 'dark' })) }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: jest.fn() }));
jest.mock('../src/hooks/queries/useCatalogs', () => ({ useCities: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useTheme } from '../src/contexts/ThemeContext';
import { useUser } from '../src/contexts/UserContext';
import { useCities } from '../src/hooks/queries/useCatalogs';
import Header from '../src/components/Header';

const render = (route = '/') => renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [route] }, React.createElement(Header)));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useTheme).mockReturnValue({ theme: 'dark' } as never);
});

test('desktop and mobile navigation contain only home, installation, and contact links', () => {
  const html = render();
  expect(html).toContain('aria-label="Основные разделы"');
  expect(html).toContain('aria-label="Основная навигация"');
  for (const [label, href] of [['Главная', '/'], ['Приложение', '/download'], ['Контакты', '/support']]) {
    expect(html).toContain(`href="${href}"`);
    expect(html.match(new RegExp(`>${label}</a>`, 'g'))).toHaveLength(2);
  }
  for (const href of ['/search', '/map', '/feed', '/shops', '/coffees', '/roasters', '/profile', '/settings', '/login', '/register']) {
    expect(html).not.toContain(`href="${href}`);
  }
  expect(html).not.toContain('Выбрать город');
  expect(html).not.toContain('Регистрация');
  expect(html).not.toContain('Войти');
  expect(html).not.toContain('Выйти');
  expect(useUser).not.toHaveBeenCalled();
  expect(useCities).not.toHaveBeenCalled();
});

test('mobile menu has an accessible native popover toggle', () => {
  const html = render();
  const toggle = html.match(/<button\b[^>]*aria-controls="mobile-navigation"[^>]*>/)?.[0];
  expect(toggle).toMatch(/popovertarget="mobile-navigation"/i);
  expect(toggle).toContain('aria-expanded="false"');
  expect(html).toContain('id="mobile-navigation" popover="auto"');
  expect(html).toContain('Открыть меню');
});

test('installation is marked as current in the light theme without marking a retired discovery section', () => {
  jest.mocked(useTheme).mockReturnValue({ theme: 'light' } as never);
  const html = render('/download');
  const application = html.match(/<a\b[^>]*href="\/download"[^>]*>/)?.[0];
  expect(application).toContain('aria-current="page"');
  expect(html).toContain('bg-[#FAFAF9]/90');
  expect(render('/coffee-shops/fixture-shop')).not.toContain('aria-current="page"');
});
