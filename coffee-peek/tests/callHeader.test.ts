import React, { createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import CallHeader from '../src/components/call/CallHeader';

jest.mock('../src/components/mobile-app/AppDownloadButton', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));

test('the menu starts closed and links the site pages and the sections of this page', () => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(CallHeader, { hero: createRef<HTMLElement>() })));
  expect(html).not.toContain('is-shown');
  expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="call-menu"[^>]*aria-label="Открыть меню"/);
  expect(html).toMatch(/<nav id="call-menu" aria-label="Разделы сайта">/);
  for (const href of ['/search', '/map', '/picks', '/roasters', '#feed', '#about', '#faq', '/business']) expect(html).toContain(`href="${href}"`);
});
