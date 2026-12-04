jest.mock('../src/seo/shopMetadata.mjs', () => ({ getShopUtcOffsetMinutes: () => 180 }));
import type { DetailedCoffeeShop } from '../src/api/coffeeshop';
import { checkInCountLabel, getShopMapLinks, getShopSchedule } from '../src/utils/shopDetail';
const shop = (schedules: DetailedCoffeeShop['schedules'], isOpen?: boolean | null) => ({ name: 'Кофейня', cityId: 'minsk', schedules, isOpen } as DetailedCoffeeShop);
const at = (time: string) => Date.parse(time);

test('unknown and invalid coordinates use an address search, never a route to zero', () => {
  for (const latitude of [null, undefined, NaN, 91]) {
    const links = getShopMapLinks({ name: 'Кофе', location: { address: 'Минск, Ленина 1', latitude, longitude: 27.5 } } as any);
    expect(links.hasCoordinates).toBe(false);
    expect(links.directions).toContain(encodeURIComponent('Минск, Ленина 1'));
    expect(links.directions).not.toContain('destination=');
  }
  expect(getShopMapLinks({ name: 'Место', location: { latitude: 0, longitude: 0 } }).directions).toContain('destination=0,0');
});

test('hours use cafe local time and choose the next interval after a midday break', () => {
  const cafe = shop([{ dayOfWeek: 0, openTime: '06:00', closeTime: '09:00' }, { dayOfWeek: 0, openTime: '11:00', closeTime: '17:00' }]);
  expect(getShopSchedule(cafe, at('2026-12-07T08:30:00Z')).label).toBe('Открыто до 12:00');
  expect(getShopSchedule(cafe, at('2026-12-07T10:00:00Z')).label).toBe('Откроется сегодня в 14:00');
  expect(getShopSchedule(cafe, at('2026-12-07T16:59:00Z')).isOpen).toBe(true);
  expect(getShopSchedule(cafe, at('2026-12-07T17:00:00Z')).label).toBe('Откроется в Пн в 09:00');
});

test('overnight and week boundary openings retain the actual closing time', () => {
  const cafe = shop([{ dayOfWeek: 6, openTime: '19:00', closeTime: '23:00' }]);
  expect(getShopSchedule(cafe, at('2026-12-06T22:30:00Z')).label).toBe('Открыто до 02:00');
  expect(getShopSchedule(cafe, at('2026-12-05T20:00:00Z')).label).toBe('Откроется завтра в 22:00');
  expect(getShopSchedule(cafe, at('2026-12-07T00:00:00Z')).isOpen).toBe(false);
});

test('unknown opening hours stay unknown and server closed flag is preserved', () => {
  expect(getShopSchedule(shop([], null)).label).toBe('Часы не указаны');
  expect(getShopSchedule(shop([], null)).isOpen).toBeUndefined();
  expect(getShopSchedule(shop([], false)).label).toBe('Закрыто');
});

test('explicit closed days remain distinct from weekdays without known hours', () => {
  const cafe = { ...shop([], null), closedScheduleDays: [0] };
  expect(getShopSchedule(cafe, at('2026-12-07T10:00:00Z')).label).toBe('Сегодня закрыто');
  expect(getShopSchedule(cafe, at('2026-12-08T10:00:00Z')).label).toBe('Часы не указаны');
});

test('check-in counts use Russian plurals for repeated and unrated visits too', () => {
  expect([0, 1, 2, 11, 21, 22, 111].map(checkInCountLabel)).toEqual(['0 чекинов', '1 чекин', '2 чекина', '11 чекинов', '21 чекин', '22 чекина', '111 чекинов']);
});
