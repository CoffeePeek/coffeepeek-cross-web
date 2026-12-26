jest.mock('../src/api/discovery', () => ({ searchShops: jest.fn() }));
jest.mock('../src/api/coffeeshop', () => ({ getCities: jest.fn() }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/hooks/useAttributionReady', () => ({ useAttributionReady: jest.fn() }));
jest.mock('../src/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/mobile-app/AppDownloadButton', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/call/CallCollections', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/call/CallCheckIns', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/pages/HomePage.css', () => ({}));
jest.mock('../src/components/VideoSlot.css', () => ({}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));

import { existsSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { landingQuestions } from '../src/content/landingQuestions';
import { usePageTitle } from '../src/hooks/usePageTitle';
import HomePage from '../src/pages/HomePage';
import cityCatalog from '../src/seo/cityCatalog.json';

const render = () => renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(HomePage)));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useQuery).mockReturnValue({ data: undefined } as never);
});

test('the home page has one heading, every question and an indexable title', () => {
  const html = render();
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html.match(/<details/g)).toHaveLength(landingQuestions.length);
  expect(usePageTitle).toHaveBeenCalledWith('coffeepeek. — кофейни Минска и Беларуси: карта, меню и отзывы',
    { description: expect.stringContaining('Минска и Беларуси') });
  for (const href of ['/feed', '/profile', '/settings', '/login', '/register']) expect(html).not.toContain(`href="${href}`);
});

test('city pages are linked before the totals load, so search engines and slow phones get them', () => {
  const html = render();
  for (const { slug, name } of cityCatalog) expect(html).toMatch(new RegExp(`href="/cities/${slug}"[^>]*>${name}</a>`));
  expect(html).toContain('href="/cities/minsk/specialty"');
});

test('loaded totals join the links; a city without its own page stays plain text', () => {
  jest.mocked(useQuery).mockReturnValue({ data: { total: 325, cities: [{ name: 'Минск', shops: 322 }, { name: 'Москва', shops: 3 }] } } as never);
  const html = render();
  expect(html.replace(/\u00a0/g, ' ')).toContain('325 кофеен в 2 городах.');
  expect(html).toMatch(/href="\/cities\/minsk"[^>]*>Минск <b>322<\/b><\/a>/);
  expect(html).toContain('<li>Москва <b>3</b></li>');
});

test('the city photo is the evening one and the app screens are recordings', () => {
  const html = render();
  expect(html).toContain('/images/call/minsk-dark.webp');
  for (const clip of ['collections', 'map', 'shop', 'check-in']) expect(html).toContain(`<video src="/videos/${clip}.mp4"`);
});

test('every picture and clip of the page is in public/', () => {
  const files = [...render().matchAll(/\/(?:images|videos)\/[^"\s]+/g)].map(([file]) => file);
  expect(files.length).toBeGreaterThan(10);
  expect(files.filter(file => !existsSync(path.join(process.cwd(), 'public', file)))).toEqual([]);
});
