jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('../src/components/CheckInCard', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/PhotoLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/skeletons', () => ({ CheckInCardSkeleton: () => null }));
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CheckInsSection } from '../src/components/coffeeshop/CheckInsSection';
import type { CheckInDto } from '../src/api/coffeeshop';

const checkIn = { id: 'check-in', author: { slug: 'author' }, text: 'Хороший кофе', rating: { coffee: 5, service: 4, place: 3 }, createdAtUtc: '2026-09-08T12:00:00Z', photos: [], visibility: 'Public', moderationState: 'Approved' } as unknown as CheckInDto;
const props = { checkIns: [checkIn], isLoading: false, onCreateCheckIn: () => {}, coffeeShopName: 'Coffee', averageRating: 4.3, totalCount: 2 };

test('summary uses shop totals and category averages from the displayed reviews', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, props));
  expect(html).toContain('4.3 · Чекины: 2');
  expect(html).not.toContain('>Добавить</button>');
  expect(html).toContain('aria-label="Кофе" aria-valuemin="0" aria-valuemax="5" aria-valuenow="5"');
  expect(html).toContain('aria-label="Сервис" aria-valuemin="0" aria-valuemax="5" aria-valuenow="4"');
  expect(html).toContain('aria-label="Аура" aria-valuemin="0" aria-valuemax="5" aria-valuenow="3"');
  expect(html).toContain('Оценки категорий — по последним посещениям авторов среди показанных чекинов');
});

test('a shop without check-ins invites the reader to leave the first one', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, checkIns: [], totalCount: 0, emptyAction: createElement('button', null, 'Оставить чекин') }));
  expect(html).toContain('Оставьте здесь первый чекин');
  expect(html).toContain('<button>Оставить чекин</button>');
  expect(html).not.toContain('role="meter"');
  expect(html).not.toContain('NaN');
});

test('a shop with only private check-ins does not promise the first place', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, checkIns: [], totalCount: 2 }));
  expect(html).toContain('Публичных чекинов о посещении Coffee пока нет.');
  expect(html).not.toContain('первый чекин');
});

test('repeated visits remain cards, but category summary uses the latest visit of each author', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, checkIns: [checkIn, { ...checkIn, id: 'older', createdAtUtc: '2026-09-01T12:00:00Z', rating: { coffee: 1, service: 1, place: 1 } }] }));
  expect(html).toContain('aria-label="Кофе" aria-valuemin="0" aria-valuemax="5" aria-valuenow="5"');
});

test('unrated latest visits do not contribute to category averages', () => {
  const other = { ...checkIn, id: 'other', author: { slug: 'other' }, rating: null } as unknown as CheckInDto;
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, checkIns: [checkIn, other] }));
  expect(html).toContain('aria-label="Кофе" aria-valuemin="0" aria-valuemax="5" aria-valuenow="5"');
  expect(html).not.toContain('NaN');
});

test('private and unapproved cards cannot affect the displayed public category sample', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, checkIns: [checkIn,
    { ...checkIn, id: 'private', author: { slug: 'private' }, rating: { coffee: 1, service: 1, place: 1 }, visibility: 'Private' },
    { ...checkIn, id: 'pending', author: { slug: 'pending' }, rating: { coffee: 1, service: 1, place: 1 }, moderationState: 'Pending' },
  ] as unknown as CheckInDto[] }));
  expect(html).toContain('aria-label="Кофе" aria-valuemin="0" aria-valuemax="5" aria-valuenow="5"');
});

test('unrated latest visit replaces an older rating from the same author', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, checkIns: [
    { ...checkIn, id: 'latest', createdAtUtc: '2026-09-10T12:00:00Z', rating: null }, checkIn,
  ] }));
  expect(html).toContain('4.3 · Чекины: 2');
  expect(html).not.toContain('role="meter"');
});

test('invalid category values never produce invalid meters, and missing overall rating is a dash', () => {
  const html = renderToStaticMarkup(createElement(CheckInsSection, { ...props, averageRating: Number.NaN, checkIns: [{ ...checkIn, rating: { coffee: Number.NaN, service: 4, place: 3 } }] }));
  expect(html).toContain('— · Чекины: 2');
  expect(html).not.toContain('role="meter"');
  expect(html).not.toContain('NaN');
});
