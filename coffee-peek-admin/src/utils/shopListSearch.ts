import type { CommonShopListFilters, PublishedShopListFilters, ShopSortDirection } from '../api/shopListFilters';
import { emptyShopListFilters, filtersForMode, shopListFilterSchema, type ShopListFilterValues } from '../types/shopListFilters';
import { parseCoffeeWave } from '../constants/coffeeWave';

type Mode = 'published' | 'moderation';
const catalogKeys = ['equipmentIds', 'beanIds', 'roasterIds', 'brewMethodIds', 'tagIds'] as const;
const choiceKeys = ['isOpen', 'isNew', 'hasPhotos', 'isHidden', 'importedFromFile'] as const;
const numericKeys = ['coffeeWave', 'minCompleteness', 'minRating', 'latitude', 'longitude', 'radiusKm'] as const;
const personalKeys = ['favoritesOnly', 'visitedOnly'] as const;
const allKeys = ['cityId', 'type', 'priceRange', ...catalogKeys, ...choiceKeys, ...numericKeys, ...personalKeys] as const;
const publishedOnly = new Set<string>(['tagIds', 'minRating', 'favoritesOnly', 'visitedOnly', 'isHidden', 'importedFromFile']);

export function readShopListFilters(params: URLSearchParams, mode: Mode): ShopListFilterValues {
  const result: ShopListFilterValues = { ...emptyShopListFilters };
  result.cityId = params.get('cityId') ?? '';
  const type = params.get('type');
  result.type = type === 'Specialty' || type === 'CoffeeBar' || type === 'Cafe' ? type : '';
  const status = params.get('status');
  if (mode === 'published') result.status = status === 'Active' || status === 'TemporarilyClosed' || status === 'PermanentlyClosed' ? status : '';
  const price = params.get('priceRange');
  result.priceRange = price === 'Cheap' || price === 'Moderate' || price === 'Expensive' ? price : '';
  for (const key of catalogKeys) result[key] = [...new Set(params.getAll(key).filter(Boolean))].sort();
  for (const key of choiceKeys) {
    const value = params.get(key);
    result[key] = value === 'true' || value === 'false' ? value : '';
  }
  for (const key of numericKeys) result[key] = params.get(key) ?? '';
  for (const key of personalKeys) result[key] = params.get(key) === 'true';
  if (mode === 'moderation') {
    result.tagIds = [];
    result.minRating = '';
    result.favoritesOnly = false;
    result.visitedOnly = false;
    result.isHidden = '';
    result.importedFromFile = '';
  }
  return result;
}

export function writeShopListFilters(params: URLSearchParams, value: ShopListFilterValues, mode: Mode): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of allKeys) {
    next.delete(key);
    if (mode === 'moderation' && publishedOnly.has(key)) continue;
    const current = value[key];
    if (Array.isArray(current)) [...new Set(current)].sort().forEach(item => next.append(key, item));
    else if (current !== '' && current !== false) next.set(key, String(current));
  }
  // Moderation owns its status tabs separately; only published status belongs to this form.
  if (mode === 'published') {
    next.delete('status');
    if (value.status) next.set('status', value.status);
  }
  next.delete('page');
  if (next.get('sort') === 'distance' && (!value.latitude || !value.longitude)) {
    next.set('sort', 'createdAtUtc');
    next.set('direction', 'desc');
    next.delete('dir');
  }
  return next;
}

function numberFilter(value: string, label: string, min: number, max: number): number | undefined {
  if (!value.trim()) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new Error(`Проверьте фильтр «${label}».`);
  return number;
}

export function shopListApiFilters(value: ShopListFilterValues, mode: 'moderation'): CommonShopListFilters;
export function shopListApiFilters(value: ShopListFilterValues, mode: 'published'): PublishedShopListFilters;
export function shopListApiFilters(value: ShopListFilterValues, mode: Mode): PublishedShopListFilters {
  const parsed = shopListFilterSchema.safeParse(filtersForMode(value, mode));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Проверьте выбранные фильтры.');
  value = parsed.data;
  const latitude = numberFilter(value.latitude, 'Широта', -90, 90);
  const longitude = numberFilter(value.longitude, 'Долгота', -180, 180);
  const radiusKm = numberFilter(value.radiusKm, 'Радиус', Number.MIN_VALUE, 100);
  if ((latitude === undefined) !== (longitude === undefined) || (radiusKm !== undefined && latitude === undefined)) {
    throw new Error('Для поиска рядом укажите широту и долготу.');
  }
  const result: PublishedShopListFilters = {
    cityId: value.cityId || undefined,
    type: value.type || undefined,
    coffeeWave: value.coffeeWave ? parseCoffeeWave(Number(value.coffeeWave)) ?? undefined : undefined,
    priceRange: value.priceRange || undefined,
    isOpen: value.isOpen === '' ? undefined : value.isOpen === 'true',
    isNew: value.isNew === '' ? undefined : value.isNew === 'true',
    hasPhotos: value.hasPhotos === '' ? undefined : value.hasPhotos === 'true',
    minCompleteness: numberFilter(value.minCompleteness, 'Заполненность', 0, 100),
    latitude, longitude, radiusKm,
  };
  for (const key of catalogKeys) {
    if (key === 'tagIds' && mode === 'moderation') continue;
    if (value[key].length) result[key] = value[key];
  }
  if (mode === 'published') {
    result.status = value.status || undefined;
    result.minRating = numberFilter(value.minRating, 'Рейтинг', 0, 5);
    result.favoritesOnly = value.favoritesOnly || undefined;
    result.visitedOnly = value.visitedOnly || undefined;
    result.isHidden = value.isHidden === '' ? undefined : value.isHidden === 'true';
    result.importedFromFile = value.importedFromFile === '' ? undefined : value.importedFromFile === 'true';
  }
  return result;
}

export function shopListPage(params: URLSearchParams): number {
  const page = Number(params.get('page') ?? 1);
  return Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1;
}

export function shopListSort<T extends string>(params: URLSearchParams, keys: readonly T[], fallback: T): T {
  const sort = params.get('sort');
  return keys.includes(sort as T) ? sort as T : fallback;
}

export function shopListDirection(params: URLSearchParams): ShopSortDirection {
  return (params.get('direction') ?? params.get('dir')) === 'asc' ? 'asc' : 'desc';
}
