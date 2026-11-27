import { attributionDevice, externalEntry, publicLinkCode, safeDownloadPath, shareDestination } from '../src/lib/attributionEntry';

test('device context contains coarse browser-reported categories without raw UA or model', () => {
  expect(attributionDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1')).toEqual({ os: 'ios', browser: 'safari', deviceType: 'mobile', osVersion: '18.1' });
  expect(attributionDevice('Mozilla/5.0 (Linux; Android 15; ExampleModel) Chrome/130.0 Mobile Safari/537.36')).toEqual({ os: 'android', browser: 'chrome', deviceType: 'mobile', osVersion: '15' });
  expect(attributionDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari/605.1', 5)).toEqual({ os: 'ios', browser: 'safari', deviceType: 'tablet' });
  expect(attributionDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36 Edg/130')).toEqual({ os: 'windows', browser: 'edge', deviceType: 'desktop' });
});

test('normalizes only bounded campaign codes and sends referrer origin without secrets', () => {
  expect(externalEntry('https://coffeepeek.by/shops?utm_source=Instagram&utm_medium=organic_social&utm_campaign=winter&utm_content=profile_bio&token=secret', 'https://www.google.com/search?q=private')).toEqual({
    kind: 'external', landingPath: '/shops', utm: { source: 'instagram', medium: 'organic_social', campaign: 'winter', content: 'profile_bio' }, referrerOrigin: 'https://www.google.com',
  });
  expect(externalEntry('https://coffeepeek.by/collections/private?utm_source=Someone@email&token=secret', 'https://user:pass@example.com/a')).toEqual({ kind: 'external', landingPath: '/' });
  expect(externalEntry('https://coffeepeek.by/profile?token=secret', 'https://coffeepeek.by/shops')).toEqual({ kind: 'external', landingPath: '/' });
});
test('public code and handoff validation refuse URL injection', () => {
  expect(publicLinkCode('valid_public_code_123')).toBe('valid_public_code_123');
  for (const value of [null, 'short', '../not-a-code', 'x'.repeat(129)]) expect(publicLinkCode(value)).toBeUndefined();
  expect(safeDownloadPath('/download/android?handoff=opaque_123-abc', 'google_play')).toBe(true);
  for (const value of ['//evil.test', 'https://evil.test/download/android?handoff=a', '/download/ios?handoff=a', '/download/android?handoff=a&userId=secret']) expect(safeDownloadPath(value, 'google_play')).toBe(false);
});
test('sharing uses a strict destination union and never includes unlisted collection credentials', () => {
  expect(shareDestination('/coffee-shops/nice-shop?cp_link=secret')).toEqual({ kind: 'entity', entityType: 'coffee_shop', slug: 'nice-shop' });
  expect(shareDestination('/coffees')).toEqual({ kind: 'catalog', catalog: 'coffees' });
  expect(shareDestination('/check-ins/11111111-1111-4111-8111-111111111111')).toEqual({ kind: 'check_in', id: '11111111-1111-4111-8111-111111111111' });
  for (const path of ['/collections/private?access=secret', '/shops/a/edit', '/profile/delete', '//evil.test', '/coffees/%']) expect(shareDestination(path)).toBeUndefined();
});
