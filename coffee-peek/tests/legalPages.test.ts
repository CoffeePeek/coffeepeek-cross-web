jest.mock('../src/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/layouts/LegalPageLayout.css', () => ({}));
jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({ user: null, isLoading: false }) }));
jest.mock('../src/api/attribution', () => ({ attributionApi: { preference: jest.fn() } }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PrivacyPolicyPage from '../src/pages/PrivacyPolicyPage';
import TermsOfServicePage from '../src/pages/TermsOfServicePage';
import { LEGAL } from '../src/constants/legal';

test.each([
  { Page: PrivacyPolicyPage, route: '/privacy', title: 'Политика конфиденциальности', count: 14 },
  { Page: TermsOfServicePage, route: '/terms', title: 'Условия использования', count: 15 },
])('$title: every contents link resolves to a unique section and existing data controls remain available', ({ Page, route, title, count }) => {
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client: new QueryClient() }, React.createElement(MemoryRouter, { initialEntries: [route] }, React.createElement(Page))));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const links = [...html.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
  const sections = [...html.matchAll(/<section id="([^"]+)"/g)].map(match => match[1]);
  expect(new Set(ids).size).toBe(ids.length);
  expect(sections).toHaveLength(count);
  for (const id of links) expect(ids).toContain(id);
  for (const id of sections) expect(links).toContain(id);
  expect(links).toContain('analytics-settings');
  expect(html).toContain('id="analytics-settings"');
  expect(html).toContain('aria-current="location"');
  expect(html).toContain('class="legal-document"');
  expect(html).toContain(title);
  expect(html).toContain(LEGAL.updatedAt);
  expect(html).toContain('Вернуться назад');
  expect(html).not.toContain('max-w-4xl');
  // Privacy links to this anchor for the legal basis of café programs.
  if (route === '/terms') expect(ids).toContain('cafe-programs');
  if (route === '/privacy') {
    expect(html).toContain('/terms#cafe-programs');
    expect(ids).toContain('posthog');
    expect(ids).toContain('data-deletion');
  }
});
