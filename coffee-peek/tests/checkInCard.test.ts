jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({ user: null }) }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/hooks/queries/useCheckIns', () => ({
  useCheckInHelpful: () => ({ error: null, isPending: false }),
  useCheckInVisibility: () => ({ error: null, isPending: false }),
  useDeleteCheckIn: () => ({ error: null, isPending: false }),
}));
jest.mock('../src/components/CheckInPhotos', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/CheckInDrinkPhoto', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/HomeCheckInCard', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/PhotoLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/ReportCheckInButton', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/utils/errorHandler', () => ({ getErrorMessage: () => 'Ошибка' }));

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import CheckInCard from '../src/components/CheckInCard';
import type { CheckInDto } from '../src/api/coffeeshop';

const render = (props: Parameters<typeof CheckInCard>[0]) =>
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(CheckInCard, props)));

const item = {
  id: 'check-in-id', shop: null, author: null, username: 'Анна', shopName: 'Кофейня',
  text: 'Хороший кофе', rating: null, visitedAt: '2026-09-01T12:00:00Z',
  createdAtUtc: '2026-09-01T12:00:00Z', visibility: 'Public', moderationState: 'Approved',
  contentRevision: 1, rejectionReason: null, photos: [], helpfulCount: 0, isHelpfulByCurrentUser: false,
} as CheckInDto;

test('renders an unrated check-in without inventing stars or crashing', () => {
  const html = render({ item, own: true });
  expect(html).toContain('Хороший кофе');
  expect(html).toContain('Без оценки');
  expect(html).not.toContain('Оценка NaN');
  expect(html).not.toContain('role="img"');
});

test('retains the rating display for rated check-ins', () => {
  const html = render({ item: { ...item, rating: { coffee: 5, service: 4, place: 3 } } });
  expect(html).toContain('Оценка 4.0 из 5');
  expect(html).not.toContain('Без оценки');
});

test('feed cards retain read-only author profile and post links', () => {
  const published = { ...item, visibility: 'Public', moderationState: 'Approved',
    author: { slug: 'anna', canonicalPath: '/users/anna', revision: 1, isAlias: false },
  } as CheckInDto;
  const html = render({ item: published, feed: true });
  expect(html).toContain('>Анна</a>');
  expect(html).toContain('href="/users/anna"');
  expect(html).toContain('href="/check-ins/check-in-id"');
  expect(html).toContain('cursor-pointer');
});

test('cards outside the feed retain the public post link without a clickable body', () => {
  const html = render({ item, own: true });
  expect(html).toContain('href="/check-ins/check-in-id"');
  expect(html).not.toContain('cursor-pointer');
});

test('the like counter shown to guests is excluded from opening the post', () => {
  const published = { ...item, visibility: 'Public', moderationState: 'Approved', helpfulCount: 3 } as CheckInDto;
  const html = render({ item: published, feed: true });
  expect(html).toMatch(/<div data-card-control="true" class="shrink-0"><span aria-label="Отметок «Нравится»: 3"/);
});


test('owner flags and personalized likes cannot expose mutation controls in the public viewer', () => {
  const html = render({ item: { ...item, visibility: 'Public', moderationState: 'Approved', isHelpfulByCurrentUser: true, helpfulCount: 3 } as CheckInDto, own: true, feed: true });
  expect(html).toContain('Отметок «Нравится»: 3');
  for (const text of ['href="/check-ins/check-in-id/edit"', 'Удалить', 'Сделать личным', 'aria-label="Нравится"', 'aria-label="Убрать отметку']) expect(html).not.toContain(text);
});

test.each([
  { visibility: 'Private', moderationState: 'Approved' },
  { visibility: 'Public', moderationState: 'Pending' },
])('non-public cards never expose content, even with owner props: %j', flags => {
  expect(render({ item: { ...item, ...flags } as CheckInDto, own: true })).toBe('');
});
