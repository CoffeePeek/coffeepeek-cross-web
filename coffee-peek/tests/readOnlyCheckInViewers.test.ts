jest.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [] }) }));
jest.mock('../src/api/coffeeshop', () => ({ getBrewMethods: jest.fn() }));
jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({ user: { id: 'owner', address: { slug: 'anna' } } }) }));
jest.mock('../src/components/CheckInPhotos', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/CheckInDrinkPhoto', () => ({ __esModule: true, default: () => null }));
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HomeCheckInCard from '../src/components/HomeCheckInCard';
import { ShopHeader } from '../src/components/coffeeshop/ShopHeader';
import type { CheckInDto } from '../src/api/coffeeshop';

const item = {
  id: 'home-post', kind: 'Home', author: { slug: 'anna', canonicalPath: '/users/anna', revision: 1, isAlias: false }, username: 'Анна',
  home: { beanName: 'Эфиопия', brewMethodCode: 'v60', doseGrams: 18, tasteScore: 5 }, text: 'Утренний кофе',
  createdAtUtc: '2026-09-01T12:00:00Z', preparedAtUtc: '2026-09-01T12:00:00Z', photos: [],
  visibility: 'Public', moderationState: 'Approved', helpfulCount: 3, isHelpfulByCurrentUser: true,
} as unknown as CheckInDto;

test.each([false, true])('home post remains readable without owner mutations (detail: %s)', detailOnly => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(HomeCheckInCard, { item, own: true, detailOnly })));
  expect(html).toContain('Эфиопия');
  expect(html).toContain('Утренний кофе');
  for (const label of ['Редактировать', 'Удалить', 'Сделать личным', 'aria-label="Нравится"', 'aria-label="Убрать отметку']) expect(html).not.toContain(label);
  if (!detailOnly) {
    expect(html).toContain('href="/users/anna"');
    expect(html).toContain('aria-label="Поделиться публикацией"');
    expect(html).toContain('Отметок «Нравится»: 3');
  }
});

test('shop header exposes sharing but ignores legacy check-in, favorite and report callbacks', () => {
  const html = renderToStaticMarkup(React.createElement(ShopHeader, {
    shop: { name: 'Кофейня', checkInCount: 2, schedules: [] }, avgRating: 4.5, checkInsTotalCount: 2,
    textMuted: '', borderColor: '', isFavorite: true, isCheckingFavorite: false,
    onCheckIn: jest.fn(), onToggleFavorite: jest.fn(), onReportIssue: jest.fn(),
  } as any));
  expect(html).toContain('aria-label="Поделиться"');
  expect(html).toContain('2 чекинов');
  for (const label of ['Чекиниться', 'Убрать из избранного', 'Добавить в избранное', 'Сообщить о неточности']) expect(html).not.toContain(label);
});

test.each([
  { visibility: 'Private', moderationState: 'Approved' },
  { visibility: 'Public', moderationState: 'Pending' },
])('home posts with unsafe visibility remain unavailable: %j', flags => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(HomeCheckInCard, { item: { ...item, ...flags } as CheckInDto, own: true, detailOnly: true })));
  expect(html).toBe('');
});
