import { httpClient } from './core/httpClient';
import type { CatalogsBundle } from './catalogs';
import { mapAdminShopMenu, type UpdateShopMenuItemRequest } from './menu';

const shopPath = (shopId: string) => `/api/owner/coffee-shops/${encodeURIComponent(shopId)}`;

export async function readOwnerCatalogs(shopId: string, signal?: AbortSignal) {
  const { data } = await httpClient.get<CatalogsBundle>(`${shopPath(shopId)}/catalogs`, { cache: 'no-store', signal });
  return data;
}

function readMenuSnapshot(raw: unknown) {
  const revision = (raw as { menu?: { inputRevision?: unknown } } | undefined)?.menu?.inputRevision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error('Не удалось прочитать версию меню.');
  }
  return { ...mapAdminShopMenu(raw), revision };
}

export async function readOwnerMenu(shopId: string, signal?: AbortSignal) {
  const { data } = await httpClient.get<unknown>(`${shopPath(shopId)}/menu`, { cache: 'no-store', signal });
  return readMenuSnapshot(data);
}

export async function saveOwnerMenu(shopId: string, revision: number, items: UpdateShopMenuItemRequest[]) {
  const { data } = await httpClient.put<unknown>(`${shopPath(shopId)}/menu`, {
    items: items.map(({ slug, availability, price, volumeMl }) => ({ slug, availability, price, volumeMl })),
  }, { headers: { 'If-Match': String(revision) } });
  return readMenuSnapshot(data);
}
