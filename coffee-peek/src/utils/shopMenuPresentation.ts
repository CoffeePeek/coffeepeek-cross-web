import type { ShopMenuItemDto } from '../api/menu';

export interface ShopMenuGroup {
  key: string;
  title: string;
  items: ShopMenuItemDto[];
}

/** Preserve future drink categories instead of silently dropping them from the public menu. */
export function getPresentMenuGroups(items: ShopMenuItemDto[]): ShopMenuGroup[] {
  const groups = new Map<string, ShopMenuGroup>();
  for (const item of items) {
    if (item.availability?.trim().toLowerCase() !== 'present') continue;
    const category = item.category?.trim() || '';
    const key = category.toLowerCase();
    let group = groups.get(key);
    if (!group) {
      group = { key, title: key === 'espresso' ? 'Эспрессо' : key === 'filter' ? 'Фильтр' : category || 'Другие напитки', items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return ['espresso', 'filter'].flatMap(key => groups.get(key) ?? [])
    .concat([...groups.values()].filter(group => group.key !== 'espresso' && group.key !== 'filter'));
}

export function getShopMenuItemName(item: ShopMenuItemDto): string {
  return item.nameRu?.trim() || item.nameEn?.trim() || item.slug?.trim() || 'Напиток';
}

export function formatShopMenuVolume(value: number | null | undefined): string | null {
  return value != null && Number.isFinite(value) && value > 0
    ? `${value.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} мл` : null;
}

export function formatShopMenuDate(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric',
  }) : null;
}
