import { API_ENDPOINTS } from './core/apiConfig';
import { httpClient } from './core/httpClient';

export interface CafeCoffeeShelf {
  shelfVersion: string;
  items: Array<{ coffeeSlug: string; coffeeName: string; roasterName: string; weightGrams: number }>;
}

export async function getCafeCoffeeShelf(canonicalSlug: string, signal?: AbortSignal): Promise<CafeCoffeeShelf> {
  const { data } = await httpClient.get<CafeCoffeeShelf>(
    `${API_ENDPOINTS.COFFEE_SHOP.BY_SLUG(canonicalSlug)}/coffee-shelf`,
    { requiresAuth: false, credentials: 'omit', cache: 'no-store', signal },
  );
  return data;
}
