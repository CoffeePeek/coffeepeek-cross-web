jest.mock('../src/api/core/apiConfig', () => ({}));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), put: jest.fn(), post: jest.fn() } }));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn(), useQueryClient: () => ({}) }));

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useQuery } from '@tanstack/react-query';
import { httpClient } from '../src/api/core/httpClient';
import { getAdminCoffeeShelf, replaceAdminCoffeeShelf, searchShelfCandidates } from '../src/api/adminCoffeeShelf';
import { AdminCoffeeShelfEditor } from '../src/components/moderation/AdminCoffeeShelfEditor';

const stock = { coffeeSlug: 'guji', coffeeName: 'Гуджи', weightGrams: 250, isAvailable: false };
const snapshot = { revision: 42, items: [stock] };
beforeEach(() => jest.clearAllMocks());

test('direct editor only requests private shelf after the tab is activated', () => {
  jest.mocked(useQuery).mockImplementation((({ queryKey, enabled }: { queryKey: string[]; enabled: boolean }) => (
    queryKey[1] === 'branch-coffee-shelf' && enabled ? { data: snapshot, isSuccess: true } : { isPending: true }
  )) as never);
  const html = renderToStaticMarkup(createElement(AdminCoffeeShelfEditor, { shopId: 'branch', active: true }));
  expect(html).toContain('Гуджи');
  expect(html).toContain('250 г');
  expect(html).toContain('Сохранить полку');
  expect(useQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['admin', 'branch-coffee-shelf', 'branch'], enabled: true }));
  renderToStaticMarkup(createElement(AdminCoffeeShelfEditor, { shopId: 'branch', active: false }));
  expect(useQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['admin', 'branch-coffee-shelf', 'branch'], enabled: false }));
});

test('direct replacement sends precisely the quoted revision and shelf fields, stripping labels and price', async () => {
  const signal = new AbortController().signal;
  jest.mocked(httpClient.get).mockResolvedValue({ isSuccess: true, message: '', data: snapshot });
  jest.mocked(httpClient.put).mockResolvedValue({ isSuccess: true, message: '', data: { revision: 43, items: [stock] } });
  await expect(getAdminCoffeeShelf('branch', signal)).resolves.toEqual(snapshot);
  expect(httpClient.get).toHaveBeenCalledWith('/api/admin/shops/branch/coffee-shelf', { cache: 'no-store', signal });
  const maliciousExtras = { ...stock, price: 99, currency: 'BYN' };
  await expect(replaceAdminCoffeeShelf('branch', snapshot.revision, [maliciousExtras], signal)).resolves.toMatchObject({ revision: 43 });
  expect(httpClient.put).toHaveBeenCalledWith('/api/admin/shops/branch/coffee-shelf',
    { items: [{ coffeeSlug: 'guji', weightGrams: 250, isAvailable: false }] },
    { headers: { 'If-Match': '"42"' }, signal });
});

test('unsafe revisions never issue a mutation; conflicts are not replayed', async () => {
  await expect(replaceAdminCoffeeShelf('branch', Number.MAX_SAFE_INTEGER + 2, [])).rejects.toThrow('версию полки');
  expect(httpClient.put).not.toHaveBeenCalled();
  jest.mocked(httpClient.put).mockRejectedValue({ status: 409 });
  await expect(replaceAdminCoffeeShelf('branch', 42, [stock])).rejects.toMatchObject({ status: 409 });
  expect(httpClient.put).toHaveBeenCalledTimes(1);
});

test('catalog candidates include offline weights, ignore unknown/invalid weights and deduplicate', async () => {
  jest.mocked(httpClient.post).mockResolvedValue({ isSuccess: true, message: '', data: {
    totalPages: 7,
    items: [{ address: { slug: 'guji' }, name: 'Гуджи', matchingOffers: [
      { weightGrams: 500, price: 99 }, { weightGrams: 250 }, { weightGrams: 250 }, { weightGrams: null },
      { weightGrams: 0 }, { weightGrams: 250.5 }, { weightGrams: 100001 },
    ] }],
  } });
  const result = await searchShelfCandidates('эфиопия', 3);
  expect(result).toEqual({ totalPages: 7, items: [250, 500].map(weightGrams => ({
    coffeeSlug: 'guji', coffeeName: 'Гуджи', weightGrams, isAvailable: true,
  })) });
  expect(httpClient.post).toHaveBeenCalledWith('/api/v1/coffees/search', {
    q: 'эфиопия', filters: { availableOnly: false }, sort: 'name_asc', page: 3, pageSize: 24,
  }, { requiresAuth: false, signal: undefined });
});

test('owner shelf uses owner paths and a private account-scoped cache', async () => {
  jest.mocked(useQuery).mockReturnValue({ data: snapshot, isSuccess: true } as never);
  renderToStaticMarkup(createElement(AdminCoffeeShelfEditor, { shopId: 'branch', ownerId: 'owner-a', active: true }));
  expect(useQuery).toHaveBeenCalledWith(expect.objectContaining({
    queryKey: ['owner', 'owner-a', 'branch-coffee-shelf', 'branch'], enabled: true,
  }));
  const signal = new AbortController().signal;
  jest.mocked(httpClient.get).mockResolvedValue({ isSuccess: true, message: '', data: snapshot });
  jest.mocked(httpClient.put).mockResolvedValue({ isSuccess: true, message: '', data: snapshot });
  await getAdminCoffeeShelf('branch', signal, 'owner');
  await replaceAdminCoffeeShelf('branch', 42, [stock], signal, 'owner');
  expect(httpClient.get).toHaveBeenCalledWith('/api/owner/coffee-shops/branch/coffee-shelf', { cache: 'no-store', signal });
  expect(httpClient.put).toHaveBeenCalledWith('/api/owner/coffee-shops/branch/coffee-shelf',
    { items: [{ coffeeSlug: 'guji', weightGrams: 250, isAvailable: false }] },
    { headers: { 'If-Match': '"42"' }, signal });
});
