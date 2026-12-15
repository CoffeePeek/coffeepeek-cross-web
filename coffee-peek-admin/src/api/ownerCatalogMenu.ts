import { httpClient } from './core/httpClient';
import type { CatalogsBundle } from './catalogs';
import { mapAdminShopMenu, type UpdateShopMenuItemRequest } from './menu';

export const ownerMenuKey = (userId: string, shopId: string) => ['owner', userId, 'menu', shopId] as const;

export type OwnerShopTag = { id: string; slug: string; name: string; policy: 'Factual' | 'Editorial' };
type OwnerCatalogs = CatalogsBundle & { tags?: OwnerShopTag[] };

const shopPath = (shopId: string) => `/api/owner/coffee-shops/${encodeURIComponent(shopId)}`;

export async function readOwnerCatalogs(shopId: string, signal?: AbortSignal) {
  const { data } = await httpClient.get<OwnerCatalogs>(`${shopPath(shopId)}/catalogs`, { cache: 'no-store', signal });
  return data;
}

function readMenuSnapshot(raw: unknown) {
  const menu = (raw as { menu?: { inputRevision?: unknown; items?: Array<{
    slug: string; availability: string | number; price?: number | null; nameRu?: string; nameEn?: string; drinkDefinitionId?: string;
  }> } } | undefined)?.menu;
  const revision = menu?.inputRevision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error('Не удалось прочитать версию меню.');
  }
  const present = (menu?.items ?? []).filter(item =>
    item.slug !== 'other' && typeof item.price === 'number' && item.price > 0 && (item.availability === 'Present' || item.availability === 1));
  const loyaltyDrinks = present.flatMap(item => item.drinkDefinitionId ? [{
    id: item.drinkDefinitionId, name: item.nameRu || item.nameEn || item.slug,
  }] : []);
  return { ...mapAdminShopMenu(raw), revision, loyaltyDrinks, missingLoyaltyDrinkIds: loyaltyDrinks.length !== present.length };
}

export async function readOwnerMenu(shopId: string, signal?: AbortSignal) {
  const { data } = await httpClient.get<unknown>(`${shopPath(shopId)}/menu`, { cache: 'no-store', signal });
  return readMenuSnapshot(data);
}

export async function saveOwnerMenu(shopId: string, revision: number, items: UpdateShopMenuItemRequest[], orderedSlugs?: string[]) {
  const { data } = await httpClient.put<unknown>(`${shopPath(shopId)}/menu`, {
    items: items.map(({ slug, availability, price, volumeMl }) => ({ slug, availability, price, volumeMl })),
    ...(orderedSlugs === undefined ? {} : { orderedSlugs }),
  }, { headers: { 'If-Match': String(revision) } });
  return readMenuSnapshot(data);
}

export type OwnerEditorialState = { coffeeWave: 1 | 2 | 3 | 4 | null; tagIds: string[] };
export type OwnerEditorialChange = { baseline: OwnerEditorialState; proposed: OwnerEditorialState };
type OwnerEditorialProposal = { id: string; status: 'Pending' | 'Approved' | 'Rejected' | 0 | 1 | 2; payload?: { ownerEditorial?: OwnerEditorialChange }; rejectionReason?: string | null };
const proposals = '/api/ShopChangeRequests';

export async function readOwnerEditorialProposal(shopSlug: string, signal?: AbortSignal) {
  const { data } = await httpClient.get<{ items: OwnerEditorialProposal[] }>(`${proposals}/mine`, {
    cache: 'no-store', signal, params: { shop: shopSlug, section: 9, page: 1, pageSize: 1 },
  });
  return data.items[0] ?? null;
}

export async function proposeOwnerEditorial(shopId: string, change: OwnerEditorialChange) {
  const { data } = await httpClient.post<OwnerEditorialProposal>(
    `${proposals}/owner-editorial/${encodeURIComponent(shopId)}`, change,
  );
  return data;
}
