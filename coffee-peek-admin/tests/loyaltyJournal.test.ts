jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../src/components/ui/ConfirmDialog', () => ({ ConfirmDialog: ({ onConfirm, onCancel, error, message, confirmLabel }: any) => {
  const React = require('react');
  return React.createElement('div', { role: 'alertdialog' }, message, error && React.createElement('p', { role: 'alert' }, error),
    ...['', '  Ошибка бариста  '].map((reason) => React.createElement('button', {
      key: reason, onClick: () => Promise.resolve(onConfirm(reason)).catch(() => undefined),
    }, reason ? confirmLabel : 'Без причины')),
    React.createElement('button', { key: 'close', onClick: onCancel }, 'Закрыть'));
} }));
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';
import { httpClient } from '../src/api/core/httpClient';
import { ApiRequestError } from '../src/api/core/types';
import type { LoyaltySummary, LoyaltyVisit } from '../src/api/loyaltyJournal';

const get = jest.mocked(httpClient.get);
const post = jest.mocked(httpClient.post);
const path = '/api/loyalty/owner/shops/shop/visits';
const result = (data: unknown) => ({ success: true, message: '', data }) as never;
const visit = (id: string, over: Partial<LoyaltyVisit> = {}): LoyaltyVisit => ({
  visitId: id, createdAtUtc: '2026-12-27T09:00:00Z', guestId: 'card-aaaaaa', qr: 'Phone', result: 'Stamp',
  drink: { drinkId: 'latte', slug: 'latte', nameRu: 'Латте', nameEn: 'Latte' },
  repeatAttemptAtUtc: null, cancellation: null, canCancel: true, ...over,
});
let summary: LoyaltySummary;
let pages: Record<string, { items: LoyaltyVisit[]; nextCursor: string | null }>;
let dom: JSDOM, client: QueryClient, root: ReturnType<typeof import('react-dom/client').createRoot>;

beforeEach(() => {
  jest.resetAllMocks();
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
  summary = { stamps: 12, benefits: 2, guests: 5, cancelledStamps: 1, flaggedGuests: [] };
  pages = { first: { items: [visit('one')], nextCursor: null } };
  get.mockImplementation(async (url, config) => url.endsWith('/summary') ? result(summary)
    : result(pages[config?.params?.guestId ?? config?.params?.cursor ?? 'first']));
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); dom.window.close(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
async function mount() {
  const { LoyaltyJournal } = require('../src/components/owner/LoyaltyJournal');
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(LoyaltyJournal, { shopId: 'shop', accountId: 'owner' }))));
  await settle();
}
const text = () => document.body.textContent!;
const button = (label: string) => [...document.querySelectorAll('button')].find((node) => node.textContent === label);
async function click(label: string) {
  expect(button(label)).toBeTruthy();
  await act(async () => button(label)!.click());
  await settle();
}
const dialog = () => document.querySelector('[role="alertdialog"]');

test('shows totals for the period and loads older drinks on request', async () => {
  pages = {
    first: { items: [visit('one')], nextCursor: 'older' },
    older: { items: [visit('two', { result: 'Benefit', qr: 'Printed', canCancel: false, drink: { drinkId: 'x', slug: '', nameRu: '', nameEn: '' } })], nextCursor: null },
  };
  await mount();
  expect([...document.querySelectorAll('dd')].map((node) => node.textContent)).toEqual(['12', '2', '5', '1']);
  const { from, to } = get.mock.calls.find(([url]) => url === `${path}/summary`)![1]!.params!;
  expect(Date.parse(to) - Date.parse(from)).toBe(30 * 24 * 60 * 60 * 1000);
  await click('Показать ещё');
  expect(text()).toContain('Напиток удалён из каталога');
  expect(text()).toContain('печатный QR');
  expect(document.querySelectorAll('li')).toHaveLength(2);
  expect([...document.querySelectorAll('button')].filter((node) => node.textContent === 'Отменить штамп')).toHaveLength(1);
  expect(button('Показать ещё')).toBeUndefined();
});

test('opens the drinks of a guest worth checking and returns to everyone', async () => {
  summary.flaggedGuests = [{ guestId: 'card-bbbbbb', visits: 6, repeatAttempts: 4, oftenAtLimit: true, printedQrOnly: true }];
  pages['card-bbbbbb'] = { items: [visit('three', { guestId: 'card-bbbbbb' })], nextCursor: null };
  await mount();
  expect(text()).toContain('до конца лимита, раз: 4');
  expect(text()).toContain('Только печатный QR, напитков: 6');
  await click('Показать напитки');
  expect(get).toHaveBeenLastCalledWith(path, expect.objectContaining({ params: { limit: 20, guestId: 'card-bbbbbb' } }));
  await click('Показать всех');
  expect(button('Гость AAAAAA')).toBeTruthy();
});

test('cancels a stamp only with a reason and keeps the record', async () => {
  await mount();
  await click('Отменить штамп');
  await click('Без причины');
  expect(dialog()!.textContent).toContain('Напишите причину отмены.');
  expect(post).not.toHaveBeenCalled();

  summary = { ...summary, stamps: 11, cancelledStamps: 2 };
  post.mockResolvedValue(result(visit('one', { canCancel: false, cancellation: { cancelledAtUtc: '2026-12-27T10:00:00Z', reason: 'Ошибка бариста' } })));
  await act(async () => [...dialog()!.querySelectorAll('button')].find((node) => node.textContent === 'Отменить штамп')!.click());
  await settle();
  expect(post).toHaveBeenCalledWith(`${path}/one/cancel`, { reason: 'Ошибка бариста' });
  expect(dialog()).toBeNull();
  expect(text()).toContain('Причина: Ошибка бариста');
  expect(button('Отменить штамп')).toBeUndefined();
  expect(document.querySelector('dd')!.textContent).toBe('11');
});

test('a stamp spent meanwhile stays, and closing the message refreshes the journal', async () => {
  await mount();
  await click('Отменить штамп');
  post.mockRejectedValue(new ApiRequestError(409, 'spent', undefined, 'STAMP_SPENT'));
  await act(async () => [...dialog()!.querySelectorAll('button')].find((node) => node.textContent === 'Отменить штамп')!.click());
  await settle();
  expect(dialog()!.textContent).toContain('уже потрачен или сгорел');
  pages.first.items = [visit('one', { canCancel: false })];
  await click('Закрыть');
  expect(dialog()).toBeNull();
  expect(button('Отменить штамп')).toBeUndefined();
});

test('a failed journal can be retried while the totals stay visible', async () => {
  get.mockImplementation(async (url) => { if (url.endsWith('/summary')) return result(summary); throw new Error('Нет связи'); });
  await mount();
  expect(document.querySelector('[role="alert"]')!.textContent).toContain('Нет связи');
  expect(document.querySelectorAll('dd')).toHaveLength(4);
  get.mockImplementation(async () => result(pages.first));
  await click('Повторить');
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(text()).toContain('Латте');
});
