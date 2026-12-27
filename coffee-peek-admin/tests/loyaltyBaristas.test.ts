jest.mock('../src/api/loyaltyBaristas', () => ({ readBaristas: jest.fn(), inviteBarista: jest.fn(), removeBarista: jest.fn() }));
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';
import { ApiRequestError } from '../src/api/core/types';
import * as baristas from '../src/api/loyaltyBaristas';

const api = jest.mocked(baristas);
const barista = (over: Partial<baristas.LoyaltyBarista> = {}): baristas.LoyaltyBarista => ({
  id: 'one', userName: 'anna', profilePath: '/users/anna', status: 'Invited', sinceUtc: '2026-12-27T10:00:00Z', expiresAtUtc: '2027-01-03T10:00:00Z', ...over,
});
let dom: JSDOM, client: QueryClient, root: ReturnType<typeof import('react-dom/client').createRoot>;

beforeEach(() => {
  jest.resetAllMocks();
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const key of ['HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'CustomEvent', 'getComputedStyle'])
    Object.assign(globalThis, { [key]: (dom.window as never)[key] });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); dom.window.close(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
const text = () => document.body.textContent!;
const button = (name: string) => [...document.querySelectorAll('button')].filter((node) => (node.getAttribute('aria-label') ?? node.textContent) === name).at(-1)!;
const click = async (name: string) => { await act(async () => button(name).click()); await settle(); };
async function mount() {
  const { LoyaltyBaristas } = require('../src/components/owner/LoyaltyBaristas');
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(LoyaltyBaristas, { shopId: 'shop', accountId: 'owner' }))));
  await settle();
}
async function type(value: string) {
  const input = document.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

test('invites by username, clears the field and refreshes the list', async () => {
  api.readBaristas.mockResolvedValueOnce([]).mockResolvedValue([barista()]);
  api.inviteBarista.mockResolvedValue(barista());
  await mount();
  expect(button('Пригласить').disabled).toBe(true);
  await type(' anna ');
  await click('Пригласить');
  expect(api.inviteBarista).toHaveBeenCalledWith('shop', 'anna');
  expect(document.querySelector('input')!.value).toBe('');
  expect(text()).toContain('Приглашение ждёт anna');
  expect(text()).toContain('Ждёт ответа');
});

test('explains an unknown name and keeps what was typed', async () => {
  api.readBaristas.mockResolvedValue([]);
  api.inviteBarista.mockRejectedValue(new ApiRequestError(404, 'No user with this username.', undefined, 'USER_NOT_FOUND'));
  await mount();
  await type('ana');
  await click('Пригласить');
  expect(text()).toContain('Такого пользователя нет');
  expect(document.querySelector('input')!.value).toBe('ana');
});

test('shows every state and removes access only after confirmation', async () => {
  const gone = barista({ id: 'three', userName: null, profilePath: null, status: 'Active', expiresAtUtc: null });
  api.readBaristas.mockResolvedValue([barista({ status: 'Active', expiresAtUtc: null }), barista({ id: 'two', userName: 'ivan', status: 'Expired' }), gone]);
  api.removeBarista.mockRejectedValueOnce(new Error('Сервер недоступен')).mockResolvedValue([gone]);
  await mount();
  for (const part of ['Показывает QR', 'Приглашение истекло', 'Аккаунт недоступен']) expect(text()).toContain(part);
  await click('Убрать: anna');
  expect(api.removeBarista).not.toHaveBeenCalled();
  expect(text()).toContain('Код, который сейчас открыт на телефоне, тоже перестанет работать.');
  await click('Убрать');
  expect(text()).toContain('Сервер недоступен');
  await click('Убрать');
  expect(api.removeBarista).toHaveBeenLastCalledWith('shop', 'one');
  expect(text()).not.toContain('anna');
  expect(text()).toContain('Аккаунт недоступен');
});
