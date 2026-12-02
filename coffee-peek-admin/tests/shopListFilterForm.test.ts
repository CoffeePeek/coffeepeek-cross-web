import {
  countShopListFilters, emptyShopListFilters, filtersForMode, shopListFilterSchema,
  type ShopListFilterValues,
} from '../src/types/shopListFilters';

const values = (patch: Partial<ShopListFilterValues> = {}) => ({ ...emptyShopListFilters, ...patch });

test('filter form accepts no restrictions and preserves explicit zero values', () => {
  expect(shopListFilterSchema.safeParse(values()).success).toBe(true);
  const parsed = shopListFilterSchema.parse(values({ latitude: ' 0 ', longitude: '0', minRating: '0', minCompleteness: '0' }));
  expect(parsed.latitude).toBe('0');
  expect(parsed.minRating).toBe('0');
  expect(parsed.minCompleteness).toBe('0');
});

test.each([
  { latitude: '91', longitude: '20' },
  { latitude: '10', longitude: '-181' },
  { minRating: '5.1' },
  { minRating: 'NaN' },
  { minCompleteness: '3.2' },
  { minCompleteness: '-1' },
  { radiusKm: '0', latitude: '10', longitude: '20' },
  { radiusKm: '101', latitude: '10', longitude: '20' },
])('filter form rejects out-of-range or malformed numeric restrictions: %j', patch => {
  expect(shopListFilterSchema.safeParse(values(patch)).success).toBe(false);
});

test('location restrictions require a coordinate pair and a radius requires an origin', () => {
  const latitudeOnly = shopListFilterSchema.safeParse(values({ latitude: '53.9' }));
  expect(latitudeOnly.success).toBe(false);
  if (!latitudeOnly.success) expect(latitudeOnly.error.issues.some(issue => issue.path[0] === 'longitude')).toBe(true);
  expect(shopListFilterSchema.safeParse(values({ longitude: '27.56' })).success).toBe(false);
  expect(shopListFilterSchema.safeParse(values({ radiusKm: '3' })).success).toBe(false);
  expect(shopListFilterSchema.safeParse(values({ latitude: '53.9', longitude: '27.56', radiusKm: '3' })).success).toBe(true);
});

test('each catalog filter allows up to thirty choices', () => {
  const ids = Array.from({ length: 30 }, (_, index) => String(index));
  expect(shopListFilterSchema.safeParse(values({ equipmentIds: ids })).success).toBe(true);
  expect(shopListFilterSchema.safeParse(values({ equipmentIds: [...ids, 'extra'] })).success).toBe(false);
});

test('moderation drops published-only restrictions without losing shared filters', () => {
  const original = values({ cityId: 'city', equipmentIds: ['equipment'], tagIds: ['tag'], minRating: '4',
    status: 'PermanentlyClosed', isHidden: 'false', importedFromFile: 'true', visitedOnly: true, favoritesOnly: true });
  const moderation = filtersForMode(original, 'moderation');
  expect(moderation).toMatchObject({ cityId: 'city', equipmentIds: ['equipment'], tagIds: [], minRating: '',
    status: '', isHidden: '', importedFromFile: '', visitedOnly: false, favoritesOnly: false });
  expect(original.tagIds).toEqual(['tag']);
});

test('summary counts selected filter groups, with location counted once', () => {
  expect(countShopListFilters(values({ cityId: 'city', isOpen: 'false', equipmentIds: ['a', 'b'],
    latitude: '53.9', longitude: '27.56', radiusKm: '3', favoritesOnly: true }), 'published')).toBe(5);
  expect(countShopListFilters(values({ tagIds: ['tag'], minRating: '4', favoritesOnly: true }), 'moderation')).toBe(0);
  expect(countShopListFilters(values({ type: 'Specialty' }), 'published')).toBe(0);
  expect(countShopListFilters(values({ type: 'Specialty', status: 'Active' }), 'published')).toBe(1);
  expect(countShopListFilters(values({ type: 'Specialty', status: 'Active' }), 'moderation')).toBe(1);
});
