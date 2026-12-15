import { httpClient } from './core/httpClient';

export type ShelfSelection = { coffeeSlug: string; weightGrams: number; isAvailable: boolean };
export type AdminShelfItem = ShelfSelection & { coffeeName: string };
export type AdminCoffeeShelf = { revision: number; items: AdminShelfItem[] };

const path = (shopId: string, scope: 'admin' | 'owner') =>
  `/api/${scope === 'owner' ? 'owner/coffee-shops' : 'admin/shops'}/${encodeURIComponent(shopId)}/coffee-shelf`;
export const branchShelfQueryKey = (shopId: string) => ['admin', 'branch-coffee-shelf', shopId] as const;
export const shelfItemKey = ({ coffeeSlug, weightGrams }: Pick<ShelfSelection, 'coffeeSlug' | 'weightGrams'>) => `${coffeeSlug}:${weightGrams}`;

export async function getAdminCoffeeShelf(shopId: string, signal?: AbortSignal, scope: 'admin' | 'owner' = 'admin'): Promise<AdminCoffeeShelf> {
  const { data } = await httpClient.get<AdminCoffeeShelf>(path(shopId, scope), { cache: 'no-store', signal });
  return data;
}

export async function replaceAdminCoffeeShelf(shopId: string, revision: number, items: readonly ShelfSelection[], signal?: AbortSignal, scope: 'admin' | 'owner' = 'admin') {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Не удалось прочитать версию полки.');
  // The backend accepts only slug/weight/availability, never a product or online offer update.
  const body = { items: items.map(({ coffeeSlug, weightGrams, isAvailable }) => ({ coffeeSlug, weightGrams, isAvailable })) };
  const { data } = await httpClient.put<AdminCoffeeShelf>(path(shopId, scope), body, {
    headers: { 'If-Match': `"${revision}"` }, signal,
  });
  return data;
}

type CandidatePage = {
  items: Array<{ address: { slug: string }; name: string; matchingOffers?: Array<{ weightGrams: number | null }> }>;
  totalPages: number;
};

export async function searchShelfCandidates(q: string, page: number, signal?: AbortSignal) {
  const { data } = await httpClient.post<CandidatePage>('/api/v1/coffees/search', {
    q, filters: { availableOnly: false }, sort: 'name_asc', page, pageSize: 24,
  }, { requiresAuth: false, signal });
  return {
    totalPages: data.totalPages,
    items: data.items.flatMap(coffee => {
      if (!coffee.address?.slug) return [];
      const weights = (coffee.matchingOffers ?? []).flatMap(({ weightGrams }) =>
        typeof weightGrams === 'number' && Number.isInteger(weightGrams) && weightGrams >= 1 && weightGrams <= 100_000 ? [weightGrams] : [],
      );
      return [...new Set(weights)].sort((a, b) => a - b).map(weightGrams => ({
        coffeeSlug: coffee.address.slug, coffeeName: coffee.name, weightGrams, isAvailable: true,
      }));
    }),
  };
}
