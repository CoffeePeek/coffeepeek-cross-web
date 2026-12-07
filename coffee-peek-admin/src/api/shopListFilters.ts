import type { CoffeeWave } from '../constants/coffeeWave';

export interface CommonShopListFilters {
  cityId?: string;
  type?: 'Specialty' | 'CoffeeBar' | 'Cafe';
  coffeeWave?: CoffeeWave;
  priceRange?: 'Cheap' | 'Moderate' | 'Expensive';
  equipmentIds?: string[];
  beanIds?: string[];
  roasterIds?: string[];
  brewMethodIds?: string[];
  isOpen?: boolean;
  isNew?: boolean;
  hasPhotos?: boolean;
  minCompleteness?: number;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
}

export interface PublishedShopListFilters extends CommonShopListFilters {
  status?: 'Active' | 'TemporarilyClosed' | 'PermanentlyClosed';
  tagIds?: string[];
  minRating?: number;
  favoritesOnly?: boolean;
  visitedOnly?: boolean;
  isHidden?: boolean;
  importedFromFile?: boolean;
}

export const publishedShopSortKeys = ['name', 'coffeeFocus', 'dataCompletenessScore', 'status', 'createdAtUtc', 'rating', 'distance'] as const;
export const moderationShopSortKeys = ['name', 'address', 'description', 'dataCompletenessScore', 'status', 'createdAtUtc', 'distance'] as const;
export type PublishedShopSortKey = typeof publishedShopSortKeys[number];
export type ModerationShopSortKey = typeof moderationShopSortKeys[number];
export type ShopSortDirection = 'asc' | 'desc';
