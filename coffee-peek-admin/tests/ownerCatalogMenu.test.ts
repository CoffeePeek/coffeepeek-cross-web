jest.mock('../src/api/core/apiConfig', () => ({}));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), put: jest.fn() } }));

import { httpClient } from '../src/api/core/httpClient';
import { readOwnerCatalogs, readOwnerMenu, saveOwnerMenu } from '../src/api/ownerCatalogMenu';

test('owner catalog reads use the owner shop route and preserve reference ids', async () => {
  const bundle = { cities: [{ id: 'city-guid', name: 'Минск' }], equipments: [], beans: [], roasters: [], brewMethods: [] };
  jest.mocked(httpClient.get).mockResolvedValueOnce({ isSuccess: true, message: '', data: bundle });
  expect(await readOwnerCatalogs('my shop')).toEqual(bundle);
  expect(httpClient.get).toHaveBeenLastCalledWith('/api/owner/coffee-shops/my%20shop/catalogs', expect.objectContaining({ cache: 'no-store' }));
});

test('owner menu reads input revision and saves changed items with that revision only', async () => {
  const payload = { menu: { inputRevision: 7, items: [] }, unmatched: [] };
  jest.mocked(httpClient.get).mockResolvedValueOnce({ isSuccess: true, message: '', data: payload });
  jest.mocked(httpClient.put).mockResolvedValueOnce({ isSuccess: true, message: '', data: payload });
  const result = await readOwnerMenu('my shop');
  expect(result.revision).toBe(7);
  const item = { slug: 'latte', availability: 'Present' as const, price: 8, currency: 'BYN' };
  await saveOwnerMenu('my shop', result.revision, [item]);
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/owner/coffee-shops/my%20shop/menu',
    { items: [{ slug: 'latte', availability: 'Present', price: 8 }] }, { headers: { 'If-Match': '7' } });
});

test('the owner menu snapshot exposes only available canonical drinks to Loyalty', async () => {
  jest.mocked(httpClient.get).mockResolvedValueOnce({ isSuccess: true, message: '', data: {
    menu: { inputRevision: 7, items: [
      { slug: 'latte', availability: 'Present', price: 8, nameRu: 'Латте', drinkDefinitionId: 'canonical-latte' },
      { slug: 'espresso', availability: 'Unknown', drinkDefinitionId: 'canonical-espresso' },
      { slug: 'other', availability: 'Present', price: 8, drinkDefinitionId: 'canonical-other' },
    ] }, unmatched: [],
  } });
  expect(await readOwnerMenu('my shop')).toMatchObject({
    loyaltyDrinks: [{ id: 'canonical-latte', name: 'Латте' }], missingLoyaltyDrinkIds: false,
  });
});

test('owner can save only ordering without overwriting existing prices', async () => {
  const menu = { inputRevision: 8, items: [
    { slug: 'latte', availability: 'Present', price: 8 },
    { slug: 'espresso', availability: 'Present', price: 6 },
  ] };
  jest.mocked(httpClient.put).mockResolvedValueOnce({ isSuccess: true, message: '', data: { menu, unmatched: [] } });
  const result = await saveOwnerMenu('my shop', 7, [], ['latte', 'espresso']);
  expect(httpClient.put).toHaveBeenLastCalledWith('/api/owner/coffee-shops/my%20shop/menu',
    { items: [], orderedSlugs: ['latte', 'espresso'] }, { headers: { 'If-Match': '7' } });
  expect(result.revision).toBe(8);
  expect(result.menu?.items.map(({ slug, price }) => [slug, price])).toEqual([['latte', 8], ['espresso', 6]]);
});
