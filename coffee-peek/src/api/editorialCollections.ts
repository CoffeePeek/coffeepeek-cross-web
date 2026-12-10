import { API_BASE_URL, API_ENDPOINTS, API_GATEWAY_URL } from './core/apiConfig';
import { httpClient } from './core/httpClient';
import type { PhotoUrlsDto } from './coffeeshop';
import type { PublicAddress } from './publicAddresses';

export interface PublicEditorialCover {
  photoId: string;
  url: string;
  thumbnailUrl?: string | null;
  sourceUrl?: string | null;
}

export interface PublicEditorialSummary {
  id: string;
  slug: string;
  canonicalPath: string;
  title: string;
  description?: string | null;
  scope: 'City' | 'Global';
  cityId?: string | null;
  cityName?: string | null;
  sortOrder: number;
  cover?: PublicEditorialCover | null;
  visibleShopCount: number;
  publishedRevisionId?: string | null;
  publishedAtUtc?: string | null;
}

export interface PublicEditorialShop {
  shopId: string;
  address: PublicAddress;
  name: string;
  coverPhoto?: { fullUrl?: string | null; urls?: PhotoUrlsDto | null } | null;
  rating?: number | null;
  checkInCount?: number;
  isOpen?: boolean | null;
  cityName?: string | null;
  streetAddress?: string | null;
  note?: string | null;
}

export interface PublicEditorialDetail extends PublicEditorialSummary {
  items: PublicEditorialShop[];
  nextCursor?: string | null;
}

export interface PublicEditorialListResponse {
  items: PublicEditorialSummary[];
  nextCursor?: string | null;
}

function getDefaultMediaBase(): string {
  const gateway = typeof API_GATEWAY_URL === 'string' ? API_GATEWAY_URL.trim() : '';
  if (/^https?:\/\//i.test(gateway)) return gateway;
  const base = typeof API_BASE_URL === 'string' ? API_BASE_URL.trim() : '';
  if (/^https?:\/\//i.test(base) || base.startsWith('/')) return base;
  return '';
}

export function resolveEditorialCoverUrl(url?: string | null, baseUrl = getDefaultMediaBase()): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password
        ? parsed.href
        : null;
    } catch {
      return null;
    }
  }

  if (!trimmed.startsWith('/api/')) return null;
  const normalizedBase = baseUrl.trim().replace(/\/+$/, '');
  if (!normalizedBase) return trimmed;
  if (/^https?:\/\//i.test(normalizedBase)) {
    try {
      const resolved = new URL(trimmed, `${normalizedBase}/`);
      return (resolved.protocol === 'https:' || resolved.protocol === 'http:') ? resolved.href : null;
    } catch {
      return null;
    }
  }
  return `${normalizedBase}${trimmed}`;
}

export function sortEditorialCollections(items: PublicEditorialSummary[]): PublicEditorialSummary[] {
  return [...items].sort((left, right) =>
    (left.sortOrder ?? 0) - (right.sortOrder ?? 0) || left.title.localeCompare(right.title, 'ru'));
}

export function mergeEditorialCollections(lists: PublicEditorialSummary[][]): PublicEditorialSummary[] {
  const unique = new Map<string, PublicEditorialSummary>();
  for (const list of lists) {
    for (const item of list) {
      if (!item?.slug || !item.canonicalPath?.startsWith('/picks/')) continue;
      if (!unique.has(item.slug)) unique.set(item.slug, item);
    }
  }
  return sortEditorialCollections([...unique.values()]);
}

export async function getEditorialCollections(
  params?: { citySlug?: string; cursor?: string },
  signal?: AbortSignal,
): Promise<PublicEditorialListResponse> {
  const queryParams = Object.fromEntries(
    Object.entries(params ?? {}).filter(([, value]) => typeof value === 'string' && value.trim().length > 0),
  );
  const response = await httpClient.get<PublicEditorialListResponse>(API_ENDPOINTS.EDITORIAL_COLLECTIONS.LIST, {
    params: Object.keys(queryParams).length ? queryParams : undefined,
    requiresAuth: false,
    signal,
  });
  const data = response.data;
  if (!data || !Array.isArray(data.items)) {
    throw new Error('Не удалось загрузить подборки');
  }
  return {
    items: sortEditorialCollections(data.items),
    nextCursor: data.nextCursor ?? null,
  };
}

export async function getAllEditorialCollections(
  cities: ReadonlyArray<{ id: string }>,
  signal?: AbortSignal,
): Promise<PublicEditorialSummary[]> {
  const slugs = [...new Set(cities.map(city => city.id?.trim()).filter(Boolean))];
  const requests = [
    getEditorialCollections(undefined, signal),
    ...slugs.map(citySlug => getEditorialCollections({ citySlug }, signal)),
  ];
  const results = await Promise.allSettled(requests);
  const fulfilled = results
    .filter((result): result is PromiseFulfilledResult<PublicEditorialListResponse> => result.status === 'fulfilled')
    .map(result => result.value.items);
  if (!fulfilled.length) {
    const firstRejected = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    throw firstRejected?.reason ?? new Error('Не удалось загрузить подборки');
  }
  return mergeEditorialCollections(fulfilled);
}

export async function getEditorialCollectionBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<PublicEditorialDetail> {
  const items: PublicEditorialShop[] = [];
  let firstPage: PublicEditorialDetail | null = null;
  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  for (let page = 0; page < 10; page++) {
    const response = await httpClient.get<PublicEditorialDetail>(API_ENDPOINTS.EDITORIAL_COLLECTIONS.BY_SLUG(slug), {
      params: cursor ? { cursor } : undefined,
      requiresAuth: false,
      signal,
    });
    const data = response.data;
    if (!data || !Array.isArray(data.items)) {
      throw new Error('Не удалось загрузить подборку');
    }
    if (!firstPage) firstPage = data;
    items.push(...data.items);
    if (!data.nextCursor || seenCursors.has(data.nextCursor)) break;
    seenCursors.add(data.nextCursor);
    cursor = data.nextCursor;
  }

  return {
    ...firstPage!,
    items,
    nextCursor: null,
  };
}
