import { countCities, numbersLabel, pickCheckIns, pickCovers, placesLabel, shortPhrase } from '../src/utils/callPage';

const visit = (change = {}) => ({ id: '1', kind: 'Shop', visibility: 'Public', moderationState: 'Approved', text: 'Вкусно', photos: [{ id: 'p' }],
  rating: { coffee: 5, service: 4, place: 4 }, ...change }) as any;

test('feed shows only approved public shop visits with a photo, words and good marks', () => {
  const good = visit();
  expect(pickCheckIns([good, visit({ visibility: 'Private' }), visit({ moderationState: 'Pending' }), visit({ photos: [] }), visit({ text: ' ' }),
    visit({ kind: 'Home' }), visit({ rating: null }), visit({ rating: { coffee: 2, service: 5, place: 5 } })])).toEqual([good]);
});

test('phrase keeps the first sentence and cuts long text at a word', () => {
  expect(shortPhrase('Отличный фильтр сегодня. Вернусь ещё.\nИ ещё')).toBe('Отличный фильтр сегодня.');
  expect(shortPhrase('лучший кофе\nвторая строка')).toBe('лучший кофе');
  const cut = shortPhrase('слово '.repeat(40));
  expect(cut.length).toBeLessThanOrEqual(91);
  expect(cut.endsWith('слово…')).toBe(true);
});

test('collections get different covers and correct plurals', () => {
  const shop = (slug: string) => ({ address: { slug }, coverPhoto: { urls: { card: `${slug}.jpg` } } }) as any;
  expect(pickCovers([[shop('a'), shop('b')], [shop('a'), shop('b')], [shop('a')], []])).toEqual(['a.jpg', 'b.jpg', undefined, undefined]);
  expect([1, 3, 12, 53].map(placesLabel)).toEqual(['1 место', '3 места', '12 мест', '53 места']);
});

test('totals leave out cities without coffee shops and read as a sentence', () => {
  expect(countCities([{ name: 'Лида', shops: 6 }, { name: 'Москва', shops: 0 }, { name: 'Минск', shops: 322 }]))
    .toEqual({ cities: [{ name: 'Минск', shops: 322 }, { name: 'Лида', shops: 6 }], total: 328 });
  const label = (shops: number, cities: number) => numbersLabel(shops, cities).replace(/\u00a0/g, ' ');
  expect([label(383, 7), label(401, 21), label(415, 1)]).toEqual(['383 кофейни в 7 городах', '401 кофейня в 21 городе', '415 кофеен в 1 городе']);
});
