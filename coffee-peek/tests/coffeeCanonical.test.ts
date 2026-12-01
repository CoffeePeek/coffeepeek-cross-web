jest.mock('../src/api/core/httpClient', () => ({ httpClient: { post: jest.fn(), get: jest.fn() } }));
import { httpClient } from '../src/api/core/httpClient';
import { getCoffeeDetails, searchCoffees } from '../src/api/discovery';
import aliases from '../src/seo/canonicalAliases.json';

const [[from, to]] = Object.entries(aliases);
const address = (canonicalPath: string) => ({ canonicalPath, slug: canonicalPath.split('/').pop(), isAlias: false, revision: 1 });

beforeEach(() => jest.clearAllMocks());

test('opening a reviewed duplicate reads the current product, preserving request cancellation and anonymous access', async () => {
  const signal = new AbortController().signal;
  const product = { name: 'Cherry Blossom', address: address(to) };
  jest.mocked(httpClient.get).mockResolvedValue({ data: product } as any);
  expect(await getCoffeeDetails(from.split('/').pop()!, signal)).toBe(product);
  expect(httpClient.get).toHaveBeenCalledWith(`/api/v1/coffees/${to.split('/').pop()}`, { requiresAuth: false, signal });
});

test('catalog links resolve duplicates and prefer current offers while keeping pagination from the server', async () => {
  const current = { name: 'Cherry Blossom', address: address(to), matchingOffers: ['current'] };
  const duplicate = { name: 'Cherry Blossom', address: address(from), matchingOffers: ['stale'] };
  jest.mocked(httpClient.post).mockResolvedValue({ data: { items: [duplicate, current], totalItems: 2, totalPages: 1 } } as any);
  const page = await searchCoffees({ filters: {}, page: 1, pageSize: 20 });
  expect(page.items).toEqual([current]);
  expect(page.totalPages).toBe(1);
});

test('equal product names without a reviewed alias remain separate products', async () => {
  const items = ['one', 'two'].map(slug => ({ name: 'Эфиопия', address: address(`/coffees/${slug}`) }));
  jest.mocked(httpClient.post).mockResolvedValue({ data: { items, totalPages: 1 } } as any);
  expect((await searchCoffees({ filters: {}, page: 1, pageSize: 20 })).items).toEqual(items);
});
