jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: { SHOP_CHANGE_REQUESTS: {
  BY_ID: (id: string) => `/api/ShopChangeRequests/${id}`,
  STATUS: (id: string) => `/api/ShopChangeRequests/${id}/status`,
} } }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), put: jest.fn() } }));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn(), useQueryClient: () => ({}) }));

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useQuery } from '@tanstack/react-query';
import { httpClient } from '../src/api/core/httpClient';
import { type ShopChangeRequestDto, getShopChangeRequest, reviewShopChangeRequest } from '../src/api/shopChangeRequests';
import { CoffeeShelfProposal, CoffeeShelfProposalReview } from '../src/components/moderation/CoffeeShelfProposal';

const request: ShopChangeRequestDto = {
  id: 'moderation-id', shopId: 'shop', submittedByUserId: 'editor', section: 'CoffeeShelf',
  payload: { coffeeShelf: { shelfVersion: 'opaque', items: [
    { coffeeSlug: 'guji', weightGrams: 250, isAvailable: true },
    { coffeeSlug: 'guji', weightGrams: 1000, isAvailable: false },
  ] } }, status: 'Pending', reviewedAtUtc: null, reviewedByUserId: null, rejectionReason: null,
  createdAtUtc: '2026-12-01T10:00:00Z', updatedAtUtc: null,
};
const renderReview = (changes: Partial<ShopChangeRequestDto> = {}) => {
  const initial = { ...request, ...changes };
  jest.mocked(useQuery).mockReturnValue({ data: initial, isSuccess: true } as never);
  return renderToStaticMarkup(createElement(CoffeeShelfProposalReview, { initial, onUpdated: jest.fn() }));
};

test('shelf proposal shows only the intended pack-size deltas and is read-only', () => {
  const html = renderToStaticMarkup(createElement(CoffeeShelfProposal, { proposal: request.payload.coffeeShelf }));
  expect(html).toContain('250 г');
  expect(html).toContain('1000 г');
  expect(html).toContain('Добавить на полку');
  expect(html).toContain('Убрать с полки');
  expect(html).not.toMatch(/<button|<input|<textarea/);
});

test('applying and terminal proposals expose no approve/reject buttons', () => {
  const pending = renderReview();
  expect(pending).toContain('Одобрить заявку');
  expect(pending).toContain('Отклонить');
  expect(pending).not.toContain('Сохранить исправления');
  const applying = renderReview({ isApplying: true, reviewedAtUtc: '2026-12-01T12:00:00Z' });
  expect(applying).toContain('Изменения применяются');
  expect(applying).not.toContain('Одобрить заявку');
  expect(applying).not.toContain('Отклонить');
  expect(renderReview({ status: 'Rejected' })).toBe('');
});

test('moderation transport only calls the existing review endpoint and reloads authoritative status', async () => {
  const signal = new AbortController().signal;
  jest.mocked(httpClient.put).mockResolvedValue({ isSuccess: true, message: '', data: null });
  jest.mocked(httpClient.get).mockResolvedValue({ isSuccess: true, message: '', data: { ...request, isApplying: true } });
  await reviewShopChangeRequest(request.id, 'Approved', null, signal);
  expect(httpClient.put).toHaveBeenCalledTimes(1);
  expect(httpClient.put).toHaveBeenCalledWith('/api/ShopChangeRequests/moderation-id/status', { status: 'Approved', comment: null }, { signal });
  await expect(getShopChangeRequest(request.id, signal)).resolves.toMatchObject({ data: { status: 'Pending', isApplying: true } });
  expect(httpClient.get).toHaveBeenCalledWith('/api/ShopChangeRequests/moderation-id', { cache: 'no-store', signal });
});
