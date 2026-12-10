import { getUnavailableShopTags, resolveActiveShopTagIds } from '../src/utils/shopTags';

const catalog = [
  { id: 'active-id', slug: 'decaf', name: 'Decaf', sortOrder: 1, isActive: true },
  { id: 'retired-id', slug: 'alternative_brewing', name: 'Альтернативное заваривание', sortOrder: 2, isActive: false },
];

test('assigned inactive tags keep their name and can be removed explicitly', () => {
  const selected = ['decaf', 'alternative_brewing'];
  expect(getUnavailableShopTags(selected, catalog)).toEqual([
    { value: 'alternative_brewing', name: 'Альтернативное заваривание', reason: 'Отключён' },
  ]);
  expect(() => resolveActiveShopTagIds(selected, catalog)).toThrow('Альтернативное заваривание');
  expect(resolveActiveShopTagIds(selected.filter(value => value !== 'alternative_brewing'), catalog)).toEqual(['active-id']);
});

test('missing assignments remain visible and block replacement until explicitly removed', () => {
  expect(getUnavailableShopTags(['missing-id'], catalog)).toEqual([
    { value: 'missing-id', name: 'missing-id', reason: 'Нет в каталоге' },
  ]);
  expect(() => resolveActiveShopTagIds(['decaf', 'missing-id'], catalog)).toThrow('missing-id');
});

test('removing all assignments saves an empty set', () => {
  expect(resolveActiveShopTagIds([], catalog)).toEqual([]);
});
