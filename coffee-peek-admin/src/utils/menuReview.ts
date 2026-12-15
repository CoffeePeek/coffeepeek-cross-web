import type { ShopChangePayloadDto } from '../api/shopChangeRequests';

export type MenuPriceDrafts = ReadonlyMap<string, string>;
export type PriceChange = { slug: string; price: number };

export function priceChanges(menu: ShopChangePayloadDto['menu'], drafts: MenuPriceDrafts) {
  const prices: PriceChange[] = [];
  for (const item of menu?.items ?? []) {
    if (item.availability !== 'Present' || !drafts.has(item.slug)) continue;
    const value = drafts.get(item.slug)!.trim().replace(',', '.');
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value) || Number(value) <= 0) return null;
    if (Number(value) !== item.price) prices.push({ slug: item.slug, price: Number(value) });
  }
  return prices;
}
