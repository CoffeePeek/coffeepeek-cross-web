jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: jest.fn(() => ({ theme: 'dark' })) }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/pages/BusinessPage.css', () => ({}));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import BusinessPage, { businessRequestHref } from '../src/pages/BusinessPage';
import { useTheme } from '../src/contexts/ThemeContext';
import { LEGAL } from '../src/constants/legal';
import business from '../src/content/business.json';

test.each(['dark', 'light'] as const)('business page renders both audiences, access steps and support for guests in %s theme', theme => {
  jest.mocked(useTheme).mockReturnValue({ theme } as never);
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/business'] }, React.createElement(BusinessPage)));
  for (const id of ['cafes', 'roasters', 'access']) expect(html).toContain(`id="${id}"`);
  expect(html).toContain('Кофейням');
  expect(html).toContain('Обжарщикам');
  expect(html).toContain('href="/support"');
  expect(html.match(/<details/g)).toHaveLength(business.questions.length);
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).not.toContain('<form');
  expect(html).not.toContain('href="/login"');
  expect(html).toContain('Мы проверим информацию');
});

test.each(['кофейне', 'обжарщику', 'бизнесу'] as const)('request for %s opens a draft addressed to existing support with ownership details', kind => {
  const url = new URL(businessRequestHref(kind));
  expect(url.protocol).toBe('mailto:');
  expect(url.pathname).toBe(LEGAL.contactEmail);
  expect(url.searchParams.get('subject')).toBe(`Доступ к ${kind} в CoffeePeek`);
  for (const field of ['Название бизнеса', 'Ссылка на страницу или адрес', 'Email аккаунта CoffeePeek', 'подтвердить связь']) {
    expect(url.searchParams.get('body')).toContain(field);
  }
});
