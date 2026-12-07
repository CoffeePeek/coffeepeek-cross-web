import { httpClient } from './core/httpClient';
import type { PublicAddress } from './publicAddresses';
import type { CoffeeFilters, ShopFilters } from '../utils/catalogSearch';
import canonicalAliases from '../seo/canonicalAliases.json';
import type { CoffeeWave } from '../utils/coffeeWave';

export interface Photo { fullUrl: string; urls: { thumbnail: string; card: string; detail: string; fullscreen: string } | null }
export interface PublicTag { slug: string; name: string; description: string | null; sortOrder: number }
export interface FilterValue { code: string; name: string; description: string | null; sortOrder: number }
export interface FilterGroup { code: string; name: string; selection: 'or'; values: FilterValue[] }
export interface FacetGroup { code: string; name: string; selection: 'single' | 'or' | 'and'; options: { code: string; name: string; count: number; selected: boolean }[] }
export interface Facets { totalItems: number; groups: FacetGroup[]; priceRange?: { currency: string; weightGrams: number; min: number; max: number } | null }
export interface Classification {
  defaultBrewPurposes: string[]; caffeine: string | null; roastLevel: string | null; acidity: string | null;
  processing: string[]; fermentation: string[]; tasteGroups: string[]; composition: string | null;
}
export interface CoffeeOffer {
  offerKey: string; weightGrams: number | null; price: number; currency: 'BYN' | 'RUB';
  brewPurpose: string | null; grind: string | null; availability: 'InStock' | 'OutOfStock' | 'Unknown';
  availabilityScope: 'online' | 'in_store'; sellerName: string; sourceUrl: string; checkedAtUtc: string;
}
export interface CoffeeCard {
  address: PublicAddress; name: string; roaster: { address: PublicAddress; name: string; coverPhoto: Photo | null };
  productKind: 'roasted_beans' | 'green_beans'; productForm: 'whole_beans' | 'ground_only'; classification: Classification;
  countries: { code: string; nameRu: string; nameEn: string }[]; coverPhoto: Photo | null;
  matchingOffers: CoffeeOffer[]; sortPrice: number | null; createdAtUtc: string; catalogCheckedAtUtc: string | null;
}
export interface CoffeeDetails extends Omit<CoffeeCard, 'coverPhoto' | 'matchingOffers' | 'sortPrice'> {
  description: string | null; tasteDescriptors: string[]; photos: Photo[]; offers: CoffeeOffer[];
}
export interface RoasterCard {
  address: Omit<PublicAddress, 'slug' | 'canonicalPath'> & { slug: string | null; canonicalPath: string | null };
  name: string | null; photoUrl: string | null;
  coverPhoto: { fullUrl: string | null; urls: Photo['urls'] } | null;
  tags: { slug: string | null; name: string | null; description: string | null; sortOrder: number | string }[];
  coffeeShopsCount: number | string | null; coffeeProductsCount: number | string | null;
  availableCoffeeProducts: number | string | null; isFavorite?: boolean | null;
}
export interface MatchedMenuItem {
  drinkSlug: string; name: string; brewMethod: 'espresso' | 'filter'; price: number | null;
  currency: string; volumeMl: number | null; checkedAtUtc: string | null;
}
export interface ShopCard {
  coffeeWave?: CoffeeWave | null;
  address: PublicAddress; name: string; city: PublicAddress | null; addressLine: string; coverPhoto: Photo | null;
  rating: number; checkInCount: number; isOpen: boolean | null; isVisited: boolean | null;
  isFavorite: boolean | null; distanceMeters: number | null; tags: PublicTag[]; matchingMenuItems: MatchedMenuItem[];
}
export interface Page<T> { items: T[]; totalItems: number; totalPages: number; currentPage: number; pageSize: number }
export interface SearchRequest<F> { q?: string; filters: F; sort?: string; page: number; pageSize: number }
const read = async <T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> =>
  (await httpClient.post<T>(path, body, { requiresAuth: false, signal })).data;
export const SHOP_SEARCH_PATH = '/api/v1/coffee-shops/search';
export const searchShops = (body: SearchRequest<ShopFilters>, signal?: AbortSignal) => read<Page<ShopCard>>(SHOP_SEARCH_PATH, body, signal);

export async function getShopCheckInCounts(cityId: string, signal?: AbortSignal): Promise<Record<string, number>> {
  const counts: Record<string, number> = Object.create(null);
  const request = { filters: { city: cityId }, sort: 'name_asc', pageSize: 100 };
  let page = 1;
  let result: Page<ShopCard>;
  do {
    result = await searchShops({ ...request, page }, signal);
    for (const shop of result.items) {
      if (Number.isFinite(shop.checkInCount) && shop.checkInCount > 0) {
        counts[shop.address.slug] = shop.checkInCount;
      }
    }
    page += 1;
  } while (page <= result.totalPages);
  return counts;
}

export const getRoasterCards = async (signal?: AbortSignal): Promise<RoasterCard[]> => {
  const { data } = await httpClient.get<RoasterCard[]>('/api/roasters', { requiresAuth: false, signal });
  if (!Array.isArray(data)) throw new Error('Некорректный список обжарщиков');
  return data;
};
function canonicalCoffee<T extends { address: PublicAddress }>(coffee: T): T {
  // Reviewed duplicate records only; equal names alone do not identify the same coffee.
  const path = (canonicalAliases as Record<string, string>)[coffee.address.canonicalPath];
  return path ? { ...coffee, address: { ...coffee.address, canonicalPath: path, slug: path.split('/').pop()!, isAlias: true } } : coffee;
}
export const searchCoffees = async (body: SearchRequest<CoffeeFilters>, signal?: AbortSignal) => {
  const page = await read<Page<CoffeeCard>>('/api/v1/coffees/search', body, signal);
  const items = new Map<string, CoffeeCard>();
  for (const item of page.items) {
    const coffee = canonicalCoffee(item);
    if (!items.has(coffee.address.canonicalPath) || coffee === item) items.set(coffee.address.canonicalPath, coffee);
  }
  return { ...page, items: [...items.values()] };
};
export const getCoffeeFacets = (body: { q: string; filters: CoffeeFilters }, signal?: AbortSignal) => read<Facets>('/api/v1/coffees/facets', body, signal);
export const getCoffeeDetails = async (slug: string, signal?: AbortSignal) => {
  const path = (canonicalAliases as Record<string, string>)[`/coffees/${slug}`];
  const canonicalSlug = path?.split('/').pop() || slug;
  return (await httpClient.get<CoffeeDetails>(`/api/v1/coffees/${encodeURIComponent(canonicalSlug)}`, { requiresAuth: false, signal })).data;
};
export const getRoasterTags = async (signal?: AbortSignal) =>
  (await httpClient.get<PublicTag[]>('/api/v1/catalogs/roaster-tags', { requiresAuth: false, signal })).data;
export const getCoffeeFilterValues = async (signal?: AbortSignal) =>
  (await httpClient.get<FilterGroup[]>('/api/v1/catalogs/coffee-filter-values', { requiresAuth: false, signal })).data;
