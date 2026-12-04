jest.mock('../src/hooks/useFeatureExposure', () => ({ useFeatureExposure: () => undefined }));
jest.mock('../src/lib/analytics', () => ({ captureAnalyticsEvent: jest.fn() }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: {} }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {} }));
jest.mock('../src/utils/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/components/PhotoLightbox', () => ({ __esModule: true, default: () => null }));

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShopMenuSection } from '../src/components/coffeeshop/ShopMenuSection';
import { ContactButtons } from '../src/components/coffeeshop/ContactButtons';
import type { ShopMenuDto, ShopMenuItemDto } from '../src/api/menu';
import type { DetailedCoffeeShop } from '../src/api/coffeeshop';
import { formatShopMenuDate, formatShopMenuVolume, getPresentMenuGroups, getShopMenuItemName } from '../src/utils/shopMenuPresentation';

const styleProps = { textMain: '', textMuted: '', cardBg: '', borderColor: '' };
const drink = (props: Partial<ShopMenuItemDto> = {}): ShopMenuItemDto => ({ slug: 'flat-white', nameRu: 'Флэт уайт', nameEn: 'Flat white', category: 'Espresso', availability: 'Present', price: 6.5, currency: 'BYN', volumeMl: 250, source: 'Manual', ...props });
const menu = (props: Partial<ShopMenuDto> = {}): ShopMenuDto => ({ currency: 'BYN', parseStatus: 'Ready', items: [drink()], photos: [], ...props });
const renderMenu = (value: ShopMenuDto | null) => renderToStaticMarkup(createElement(ShopMenuSection, { ...styleProps, menu: value }));
const renderContacts = (contact: DetailedCoffeeShop['shopContact']) => renderToStaticMarkup(createElement(ContactButtons, { ...styleProps, shop: { id: 'coffee', shopContact: contact } as DetailedCoffeeShop }));

test('menu keeps present future categories, orders espresso and filter first and preserves item order', () => {
  const items = [
    drink({ slug: 'tea', category: 'Tea' as ShopMenuItemDto['category'] }),
    drink({ slug: 'filter', category: 'Filter' }),
    drink({ slug: 'second', availability: ' present ' as ShopMenuItemDto['availability'], category: ' espresso ' as ShopMenuItemDto['category'] }),
    drink({ slug: 'first' }),
    drink({ slug: 'missing', availability: 'Absent' }),
    drink({ slug: 'unconfirmed', availability: 'Unknown' }),
  ];
  const grouped = getPresentMenuGroups(items);
  expect(grouped.map(group => group.key)).toEqual(['espresso', 'filter', 'tea']);
  expect(grouped[0].items.map(item => item.slug)).toEqual(['second', 'first']);
  expect(grouped[2].items[0].slug).toBe('tea');
  expect(items.map(item => item.slug)).toEqual(['tea', 'filter', 'second', 'first', 'missing', 'unconfirmed']);
});

test('public menu renders volumes, fallback names and future categories without invalid prices', () => {
  const html = renderMenu(menu({ items: [drink(), drink({ slug: 'tea', nameRu: ' ', nameEn: 'Matcha', category: 'Tea' as ShopMenuItemDto['category'], price: Number.NaN, volumeMl: null }), drink({ slug: 'hidden', nameRu: 'Недоступный', availability: 'Absent' })] }));
  expect(html).toContain('250 мл');
  expect(html).toContain('6,50 BYN');
  expect(html).toContain('Matcha');
  expect(html).toContain('Tea');
  expect(html).not.toContain('NaN');
  expect(html).not.toContain('Недоступный');
  expect(getShopMenuItemName(drink({ nameRu: '', nameEn: '', slug: 'espresso' }))).toBe('espresso');
  expect(formatShopMenuVolume(0)).toBeNull();
  expect(formatShopMenuVolume(Infinity)).toBeNull();
});

test('valid menu dates remain visible without photos and invalid dates are omitted', () => {
  const html = renderMenu(menu({ capturedAtUtc: '2026-12-01T10:00:00Z', updatedAtUtc: '2026-12-03T10:00:00Z' }));
  expect(html).toContain('Актуально на');
  expect(html).toContain('dateTime="2026-12-01T10:00:00Z"');
  expect(html).toContain('Обновлено');
  expect(renderMenu(menu({ capturedAtUtc: 'invalid' }))).not.toContain('<time');
  expect(renderMenu(menu({ updatedAtUtc: '2026-12-03T10:00:00Z' }))).toContain('Обновлено');
  expect(formatShopMenuDate('invalid')).toBeNull();
  expect(formatShopMenuDate('')).toBeNull();
});

test('menu photo previews follow sortIndex, use detail variants and expose navigation for the complete album', () => {
  const html = renderMenu(menu({ photos: [
    { storageKey: 'second', fileName: 'second.jpg', fullUrl: '/second-full.jpg', sortIndex: 2 },
    { storageKey: 'first', fileName: 'first.jpg', fullUrl: null, sortIndex: 1, urls: { detail: '/first-detail.jpg', fullscreen: '/first-full.jpg', card: '/first-card.jpg', thumbnail: '/first-thumb.jpg' } },
  ] }));
  expect(html).toContain('src="/first-detail.jpg"');
  expect(html).not.toContain('src="/first-card.jpg"');
  expect(html).toContain('aria-label="Открыть фото меню 1 из 2"');
  expect(html).toContain('aria-label="Предыдущее фото меню"');
  expect(html).toContain('aria-label="Следующее фото меню"');
  expect(renderMenu(menu({ items: [], photos: [] }))).toBe('');
  expect(renderMenu(null)).toBe('');
});

test('contacts provide full rows for call, Instagram, website and email with a separate copy control', () => {
  const html = renderContacts({ phone: '+375 (29) 123-45-67', website: 'coffee.example/menu', instagram: '@coffee', email: 'hello@coffee.example' });
  for (const href of ['tel:+375291234567', 'https://instagram.com/coffee', 'https://coffee.example/menu', 'mailto:hello@coffee.example']) expect(html).toContain(`href="${href}"`);
  expect(html.match(/<a\b/g)).toHaveLength(4);
  expect(html).toContain('aria-label="Скопировать номер телефона"');
  expect(html).toContain('aria-label="Позвонить: +375 (29) 123-45-67"');
  expect(html).toContain('coffee.example/menu');
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).not.toContain('Войти');
});

test('contacts omit unsupported or malformed targets rather than emitting unsafe navigation', () => {
  for (const website of ['javascript:alert(1)', 'data:text/html,test', 'ftp://coffee.example', 'https://user:password@coffee.example', 'http://']) {
    expect(renderContacts({ website })).toBe('');
  }
  expect(renderContacts({ phone: 'tel:garbage', email: 'hello@coffee.example?subject=bad' })).toBe('');
  expect(renderContacts({ website: 'http://coffee.example' })).toContain('href="http://coffee.example/"');
  expect(renderContacts(null)).toBe('');
});
