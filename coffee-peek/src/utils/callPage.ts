import type { CheckInDto } from '../api/coffeeshop';
import type { ShopCard } from '../api/discovery';

export const score = ({ rating }: CheckInDto) => rating ? (rating.coffee + rating.service + rating.place) / 3 : 0;

/** Opening line of a check-in, short enough for a card. */
export function shortPhrase(text: string, limit = 90): string {
  const line = text.trim().split(/\n/)[0].trim();
  const sentence = line.match(/^.{12,}?[.!?…](?=\s|$)/u)?.[0] ?? line;
  if (sentence.length <= limit) return sentence;
  return `${sentence.slice(0, limit).replace(/\s+\S*$/u, '').replace(/[,;:—-]+$/u, '')}…`;
}

/** Fresh public visits worth showing off: with a photo, a few words and good marks throughout. */
export function pickCheckIns(items: CheckInDto[]): CheckInDto[] {
  return items.filter(item => item.visibility === 'Public' && item.moderationState === 'Approved'
    && item.kind !== 'Home' && item.photos?.length && item.text?.trim()
    && item.rating && Math.min(item.rating.coffee, item.rating.service, item.rating.place) >= 4).slice(0, 14);
}

const places = new Intl.PluralRules('ru');
const placeForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'место', few: 'места' };
export const placesLabel = (count: number) => `${count} ${placeForms[places.select(count)] ?? 'мест'}`;

/** The same popular places lead several collections, so each cover goes to the first one that needs it. */
export function pickCovers(lists: ShopCard[][]): (string | undefined)[] {
  const used = new Set<string>();
  return lists.map(shops => {
    const shop = shops.find(item => item.coverPhoto?.urls?.card && !used.has(item.address.slug));
    if (shop) used.add(shop.address.slug);
    return shop?.coverPhoto?.urls?.card;
  });
}

export interface CityCount { name: string; shops: number }

/** Cities with at least one coffee shop, the biggest first. */
export function countCities(items: CityCount[]) {
  const cities = items.filter(({ shops }) => shops > 0).sort((a, b) => b.shops - a.shops || a.name.localeCompare(b.name, 'ru'));
  return { cities, total: cities.reduce((sum, { shops }) => sum + shops, 0) };
}

const shopForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'кофейня', few: 'кофейни' };
export const numbersLabel = (shops: number, cities: number) =>
  `${shops} ${shopForms[places.select(shops)] ?? 'кофеен'} в\u00a0${cities}\u00a0${places.select(cities) === 'one' ? 'городе' : 'городах'}`;
