import { telegramDestination, telegramEntry, telegramLaunch } from '../src/utils/telegram';
import { priceChanges } from '../src/utils/menuReview';

const id = '11111111-2222-4333-a444-555555555555';

test('private and direct links only carry a typed route across staff login', () => {
  for (const [type, start] of [['request', 'change'], ['shop', 'shop'], ['roaster', 'roaster']]) {
    const expected = '/telegram?' + type + '=' + id;
    expect(telegramEntry('?' + type + '=' + id + '&role=Admin', '#tgWebAppData=secret')).toBe(expected);
    expect(telegramEntry('?tgWebAppStartParam=' + start + '_' + id, '')).toBe(expected);
    expect(telegramEntry('', '#tgWebAppStartParam=' + start + '_' + id)).toBe(expected);
  }
  expect(telegramDestination('?request=' + id)).toEqual({ request: id });
  expect(telegramDestination('?shop=' + id)).toEqual({ redirect: '/shops/' + id });
  expect(telegramDestination('?roaster=' + id)).toEqual({ redirect: '/roasters/' + id });
  expect(telegramEntry('?next=https://example.com', '#tgWebAppData=secret')).toBe('/telegram');
});

test.each(['shop-reports', 'check-ins', 'check-in-reports'])('allowlisted staff queue %s', queue => {
  expect(telegramEntry('?tgWebAppStartParam=' + queue, '')).toBe('/telegram?queue=' + queue);
  expect(telegramDestination('?queue=' + queue)).toEqual({ redirect: '/' + queue });
});

test.each(['?request=../../users', '?request=' + id + '&shop=' + id, '?request=' + id + '&request=' + id,
  '?queue=//example.test', '?queue=logout', '?tgWebAppStartParam=approve_' + id, '?request=' + id + '%2Fstatus',
])('ignores malformed or ambiguous target %s', query => {
  expect(telegramDestination(query)).toEqual({ invalid: true });
});

test('recognizes the Android bridge on the original bot dashboard URL', () => {
  expect(telegramLaunch('/dashboard', '', '', true)).toBe('/dashboard');
  expect(telegramLaunch('/', '', '', true)).toBe('/');
  expect(telegramLaunch('/dashboard', '', '', false)).toBeNull();
});

test('scrubs Telegram launch data on direct staff routes and preserves filters', () => {
  expect(telegramLaunch('/catalogs', '?kind=roasters&tgWebAppData=opaque', '#tgWebAppPlatform=android&tgWebAppVersion=9.0', false))
    .toBe('/catalogs?kind=roasters');
  expect(telegramLaunch('/dashboard', '', '#tgWebAppData=opaque&tgWebAppStartParam=change_' + id, false))
    .toBe('/telegram?request=' + id);
  expect(telegramLaunch('/dashboard', '?view=stats', '#totals', true)).toBe('/dashboard?view=stats#totals');
  expect(telegramLaunch('/dashboard', '?tgWebAppStartParam=approve_' + id, '', true)).toBe('/dashboard');
});

const menu = {
  items: [
    { slug: 'latte', price: 5, availability: 'Present' as const, volumeMl: 300 },
    { slug: 'americano', price: null, availability: 'Absent' as const, volumeMl: null },
  ],
  newPhotos: [], retainedPhotoIds: [],
};

test.each(['0', '-1', '1e3', '1.000', '100000000', '', '12,3,4'])('blocks invalid BYN: %s', value => {
  expect(priceChanges(menu, new Map([['latte', value]]))).toBeNull();
});

test('send only changed Present prices, keep original immutable', () => {
  expect(priceChanges(menu, new Map([['latte', '5,00'], ['americano', '4']]))).toEqual([]);
  expect(priceChanges(menu, new Map([['latte', '7,50'], ['other', '8']]))).toEqual([{ slug: 'latte', price: 7.5 }]);
  expect(menu.items[0].price).toBe(5);
});
