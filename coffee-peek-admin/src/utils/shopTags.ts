import type { CatalogShopTag } from '../api/catalogs';

export function getUnavailableShopTags(values: string[], catalog: CatalogShopTag[]) {
  const bySlug = new Map(catalog.map(tag => [tag.slug, tag]));
  return values.flatMap(value => {
    const tag = bySlug.get(value);
    if (tag && tag.isActive !== false) return [];
    return [{ value, name: tag?.name ?? value, reason: tag ? 'Отключён' : 'Нет в каталоге' }];
  });
}

export function resolveActiveShopTagIds(values: string[], catalog: CatalogShopTag[]): string[] {
  const unavailable = getUnavailableShopTags(values, catalog);
  if (unavailable.length) {
    throw new Error(`Снимите недоступные теги перед сохранением: ${unavailable.map(tag => tag.name).join(', ')}`);
  }
  const bySlug = new Map(catalog.map(tag => [tag.slug, tag.id]));
  return [...new Set(values.map(value => bySlug.get(value)!))];
}
