import React, { createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import CallHeader from '../src/components/call/CallHeader';

jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));

test('the first screen carries only a closed menu button; the bar and its links wait', () => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(CallHeader, { hero: createRef<HTMLElement>() })));
  expect(html).not.toContain('is-shown');
  expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="call-menu"[^>]*aria-label="Открыть меню"/);
  expect(html).toMatch(/<nav id="call-menu"[^>]*hidden=""/);
  for (const href of ['#moods', '#features', '#feed', '#about', '#faq', '/business']) expect(html).toContain(`href="${href}"`);
});
