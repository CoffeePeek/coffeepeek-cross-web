import { z } from 'zod';

const optionalNumber = (min: number, max: number, message: string, integer = false) => z.string().trim().refine(value => {
  if (!value) return true;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max && (!integer || Number.isInteger(number));
}, message);
const booleanChoice = z.enum(['', 'true', 'false']);
const ids = z.array(z.string()).max(30, 'Выберите не более 30 вариантов.');

export const shopListFilterSchema = z.object({
  cityId: z.string(),
  type: z.enum(['', 'Specialty', 'CoffeeBar', 'Cafe']),
  coffeeWave: optionalNumber(1, 4, 'Выберите кофейную волну от 1 до 4.', true),
  status: z.enum(['', 'Active', 'TemporarilyClosed', 'PermanentlyClosed']),
  priceRange: z.enum(['', 'Cheap', 'Moderate', 'Expensive']),
  equipmentIds: ids,
  beanIds: ids,
  roasterIds: ids,
  brewMethodIds: ids,
  tagIds: ids,
  isOpen: booleanChoice,
  isNew: booleanChoice,
  hasPhotos: booleanChoice,
  isHidden: booleanChoice,
  importedFromFile: booleanChoice,
  minCompleteness: optionalNumber(0, 100, 'Введите целое число от 0 до 100.', true),
  minRating: optionalNumber(0, 5, 'Введите рейтинг от 0 до 5.'),
  latitude: optionalNumber(-90, 90, 'Введите широту от −90 до 90.'),
  longitude: optionalNumber(-180, 180, 'Введите долготу от −180 до 180.'),
  radiusKm: optionalNumber(Number.MIN_VALUE, 100, 'Введите радиус больше 0 и не больше 100 км.'),
  favoritesOnly: z.boolean(),
  visitedOnly: z.boolean(),
}).superRefine((value, context) => {
  if (value.latitude && !value.longitude) context.addIssue({ code: 'custom', path: ['longitude'], message: 'Укажите долготу.' });
  if (value.longitude && !value.latitude) context.addIssue({ code: 'custom', path: ['latitude'], message: 'Укажите широту.' });
  if (value.radiusKm && (!value.latitude || !value.longitude)) {
    context.addIssue({ code: 'custom', path: ['radiusKm'], message: 'Для поиска в радиусе укажите широту и долготу.' });
  }
});

export type ShopListFilterValues = z.infer<typeof shopListFilterSchema>;
export type ShopListFilterMode = 'published' | 'moderation';

export const emptyShopListFilters: ShopListFilterValues = {
  cityId: '', type: '', coffeeWave: '', status: '', priceRange: '', equipmentIds: [], beanIds: [], roasterIds: [], brewMethodIds: [], tagIds: [],
  isOpen: '', isNew: '', hasPhotos: '', isHidden: '', importedFromFile: '', minCompleteness: '', minRating: '',
  latitude: '', longitude: '', radiusKm: '', favoritesOnly: false, visitedOnly: false,
};

export function filtersForMode(value: ShopListFilterValues, mode: ShopListFilterMode): ShopListFilterValues {
  return mode === 'published' ? value : {
    ...value, status: '', tagIds: [], minRating: '', isHidden: '', importedFromFile: '', favoritesOnly: false, visitedOnly: false,
  };
}

export function countShopListFilters(value: ShopListFilterValues, mode: ShopListFilterMode): number {
  const { latitude, longitude, radiusKm, type, ...other } = filtersForMode(value, mode);
  const selectedGroups = Object.values(other).filter(item => Array.isArray(item) ? item.length > 0 : !!item).length;
  return selectedGroups + (mode === 'moderation' && type ? 1 : 0) + (latitude || longitude || radiusKm ? 1 : 0);
}
