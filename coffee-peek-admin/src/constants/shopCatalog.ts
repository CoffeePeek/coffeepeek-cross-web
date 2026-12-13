export type CoffeeFocus = 'specialty' | 'coffee_bar' | 'cafe';
export const COFFEE_FOCUS_OPTIONS: { value: CoffeeFocus; label: string; hint: string; key: string }[] = [
  { value: 'specialty', label: 'Specialty', hint: 'Третья волна / обжарка / origin', key: '1' },
  { value: 'coffee_bar', label: 'Кофейня', hint: 'Кофе — главный продукт', key: '2' },
  { value: 'cafe', label: 'Кафе', hint: 'Еда и атмосфера, кофе всё равно стоит списка', key: '3' },
];

export const COFFEE_FOCUS_LABELS: Record<CoffeeFocus, string> = {
  specialty: 'Specialty',
  coffee_bar: 'Кофейня',
  cafe: 'Кафе',
};

export const CATALOG_TAG_OPTIONS: { slug: string; label: string }[] = [
  { slug: 'laptop_friendly', label: 'Ноутбук' },
  { slug: 'specialty', label: 'Specialty' },
  { slug: 'pet_friendly', label: 'С животными' },
  { slug: 'pour_over', label: 'Пуровер' },
  { slug: 'quiet_work', label: 'Тихая работа' },
  { slug: 'to_go', label: 'С собой' },
  { slug: 'roastery', label: 'Обжарка' },
  { slug: 'confectionery', label: 'Кондитерская' },
  { slug: 'bakery', label: 'Пекарня' },
];

/** Prefer Russian labels when slug is known; otherwise use API name. */
export function catalogTagLabel(slug: string, fallbackName?: string): string {
  const known = CATALOG_TAG_OPTIONS.find((t) => t.slug === slug);
  return known?.label ?? fallbackName?.trim() ?? slug;
}

const FOCUS_ALIASES: Record<string, CoffeeFocus> = {
  specialty: 'specialty',
  Specialty: 'specialty',
  '1': 'specialty',
  coffee_bar: 'coffee_bar',
  CoffeeBar: 'coffee_bar',
  coffeeBar: 'coffee_bar',
  good_coffee: 'coffee_bar',
  '2': 'coffee_bar',
  cafe: 'cafe',
  Cafe: 'cafe',
  '3': 'cafe',
};

export const COFFEE_FOCUS_TO_API: Record<CoffeeFocus, number> = {
  specialty: 1,
  coffee_bar: 2,
  cafe: 3,
};

export function parseCoffeeFocus(value: unknown): CoffeeFocus | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return FOCUS_ALIASES[String(value)];
}
