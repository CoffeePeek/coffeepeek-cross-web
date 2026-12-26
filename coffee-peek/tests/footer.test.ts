jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/components/Footer.css', () => ({}));
jest.mock('react-router-dom', () => {
  const router = jest.requireActual('react-router-dom');
  const react = jest.requireActual('react');
  return { ...router, Link: jest.fn((props: object) => react.createElement(router.Link, props)) };
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Link, MemoryRouter } from 'react-router-dom';
import Footer from '../src/components/Footer';

const render = () => renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(Footer)));

beforeEach(() => jest.clearAllMocks());

test('same footer renders the contact card, the name and the legal documents in the app and on standalone support', () => {
  const html = render();
  expect([...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1])).toEqual([
    '/support', '/business', '/download', 'https://www.instagram.com/coffeepeek.by/', 'https://www.threads.com/@coffeepeek.by', '/', '/terms', '/privacy',
  ]);
  for (const name of ['Instagram', 'Threads']) expect(html).toContain(`aria-label="${name}"`);
  expect(html).not.toContain('mailto:');
  expect(html).not.toContain('<picture');
  expect(html.replace(/<[^>]+>/g, '')).toContain('coffeepeek.');
  (Link as unknown as jest.Mock).mockClear();
  const supportHtml = renderToStaticMarkup(React.createElement(Footer));
  expect(supportHtml.replace(/<[^>]+>/g, '')).toBe(html.replace(/<[^>]+>/g, ''));
  expect(supportHtml.match(/href="[^"]+"/g)).toEqual(html.match(/href="[^"]+"/g));
  expect(Link).not.toHaveBeenCalled();
});

test('app links keep client navigation except support; social links open a new tab', () => {
  render();
  const links = (Link as unknown as jest.Mock).mock.calls.map(([props]) => props);
  for (const to of ['/', '/business', '/download', '/terms', '/privacy']) expect(links).toContainEqual(expect.objectContaining({ to, reloadDocument: false, target: undefined }));
  expect(links).toContainEqual(expect.objectContaining({ to: '/support', reloadDocument: true }));
  for (const to of ['https://www.instagram.com/coffeepeek.by/', 'https://www.threads.com/@coffeepeek.by']) {
    expect(links).toContainEqual(expect.objectContaining({ to, target: '_blank', rel: 'noopener noreferrer' }));
  }
});

test('on /new the card stands on the photo of the city', () => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(Footer, { city: true })));
  expect(html).toContain('site-footer is-city');
  expect(html).toMatch(/<img[^>]*src="\/images\/call\/minsk-dark\.webp"[^>]*alt=""[^>]*loading="lazy"/);
});
