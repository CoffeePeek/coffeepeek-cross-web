import type { RoasterCoffeeShelfWindow, RoasterShelfBag } from '../../api/coffeeshop';

export interface ShelfSnapshot extends RoasterCoffeeShelfWindow {
  nextOffset: number;
}

function distinct(items: RoasterShelfBag[]) {
  const ids = new Set<string>();
  return items.filter(({ id }) => {
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
}

export function startShelf(window: RoasterCoffeeShelfWindow): ShelfSnapshot {
  return { ...window, items: distinct(window.items), nextOffset: window.items.length };
}

export function appendShelf(previous: ShelfSnapshot, page: RoasterCoffeeShelfWindow): ShelfSnapshot {
  return {
    ...page,
    items: distinct([...previous.items, ...page.items]),
    // Offset counts server rows, not deduplicated cards or blurred preview.
    nextOffset: previous.nextOffset + page.items.length,
  };
}

export function shelfChanged(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return 'status' in error && error.status === 409
    && 'errorCode' in error && error.errorCode === 'coffee_shelf_changed';
}

const priceFormat = new Intl.NumberFormat('ru-BY', { maximumFractionDigits: 2 });
export function shelfPrice({ minPrice, currency, weightGrams }: RoasterShelfBag): string | null {
  if (typeof minPrice !== 'number' || !Number.isFinite(minPrice) || !currency) return null;
  return `от ${priceFormat.format(minPrice)} ${currency}${weightGrams ? ` · ${weightGrams} г` : ''}`;
}
