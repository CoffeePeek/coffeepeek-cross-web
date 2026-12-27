jest.mock('../src/api/core/httpClient', () => ({ httpClient: {} }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: {} }));
jest.mock('../src/api/loyalty', () => ({
  bindLoyaltyShop: jest.fn(), changeLoyaltyStatus: jest.fn(), readLoyaltySetup: jest.fn(), saveLoyaltyDraft: jest.fn(),
}));
jest.mock('../src/components/owner/LoyaltyJournal', () => ({ LoyaltyJournal: () => 'Журнал' }));
jest.mock('../src/api/ownerCatalogMenu', () => ({ ownerMenuKey: () => ['menu'], readOwnerMenu: jest.fn() }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({ user: { id: 'owner' } }) }));
jest.mock('../src/components/ui/ConfirmDialog', () => ({ ConfirmDialog: ({ isOpen, onConfirm, onCancel, error, message, confirmLabel }: any) => {
  const React = require('react');
  return isOpen ? React.createElement('div', { role: 'alertdialog' }, message, error && React.createElement('p', { role: 'alert' }, error),
    React.createElement('button', { onClick: () => Promise.resolve(onConfirm()).catch(() => undefined) }, confirmLabel),
    React.createElement('button', { onClick: onCancel }, 'Отмена')) : null;
} }));
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';
import { MemoryRouter } from 'react-router-dom';
import { ApiRequestError } from '../src/api/core/types';
import * as api from '../src/api/loyalty';
import { readOwnerMenu } from '../src/api/ownerCatalogMenu';

const loyalty = jest.mocked(api);
const business = { businessId: 'business', shopIds: ['shop'], pointIds: ['point'] };
const draft: api.LoyaltyRules = {
  name: 'Кофе', threshold: 6, eligibleDrinkIds: ['latte'], rewardDrinkIds: ['latte'], pointIds: ['point'],
  discountedAccrual: true, rewardValidityDays: 30, benefitKind: 'FreeDrink', discountPercent: null,
  stampIntervalHours: 3, printedQrStamps: true, stampValidityDays: null,
};
const active: api.LoyaltyProgram = { businessId: 'business', programId: 'program', name: 'Кофе', status: 'Active', revision: 4, draft, publishedRule: draft };
const onDirtyChange = jest.fn();
let dom: JSDOM, client: QueryClient, root: ReturnType<typeof import('react-dom/client').createRoot>;

beforeEach(() => {
  jest.resetAllMocks();
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
  jest.mocked(readOwnerMenu).mockResolvedValue({ loyaltyDrinks: [{ id: 'latte', name: 'Латте' }, { id: 'espresso', name: 'Эспрессо' }], missingLoyaltyDrinkIds: false } as never);
  loyalty.saveLoyaltyDraft.mockImplementation(async (_business, rules, _request, program) =>
    ({ ...(program ?? { ...active, status: 'Draft', revision: 0, publishedRule: null }), revision: (program?.revision ?? 0) + 1, draft: rules }));
  loyalty.changeLoyaltyStatus.mockImplementation(async (program, action) =>
    ({ ...program, revision: program.revision + 1, status: action === 'pause' ? 'Paused' : 'Active', name: program.draft.name, publishedRule: program.draft }));
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); dom.window.close(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
async function mount(setup: api.LoyaltySetup) {
  loyalty.readLoyaltySetup.mockResolvedValue(setup);
  const { OwnerShopLoyaltyPanel } = require('../src/pages/OwnerShopLoyaltyPage');
  const shop = { id: 'shop', name: 'Зерно', publicSlug: 'zerno', status: 'Active', isHidden: false };
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null,
    createElement(OwnerShopLoyaltyPanel, { shop, onDirtyChange })))));
  await settle();
}
const button = (text: string) => [...document.querySelectorAll('button')].find((node) => node.textContent === text);
async function click(node: Element | null | undefined) {
  expect(node).toBeTruthy();
  await act(async () => (node as HTMLElement).click());
  await settle();
}
async function type(name: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

test('turns a new program on in one step after showing the guest view', async () => {
  loyalty.bindLoyaltyShop.mockResolvedValue(business);
  await mount({ business: null, program: null });
  expect(document.body.textContent).toContain('6 из 7, следующий бесплатно');
  expect(document.body.textContent).not.toContain('Журнал');
  await click(button('Включить программу'));
  expect(document.querySelectorAll('[role="alert"]')).toHaveLength(2);
  expect(button('Включить')).toBeUndefined();

  for (const choice of [...document.querySelectorAll('button')].filter((node) => node.textContent === 'Выбрать все')) await click(choice);
  await type('everyNth', '5');
  expect(document.body.textContent).toContain('4 из 5, следующий бесплатно');
  await click(button('Включить программу'));
  expect(document.querySelector('[role="alertdialog"]')!.textContent).toContain('Каждый 5-й напиток бесплатно');
  expect(loyalty.saveLoyaltyDraft).not.toHaveBeenCalled();
  await click(button('Включить'));

  expect(loyalty.saveLoyaltyDraft).toHaveBeenCalledWith('business', expect.objectContaining({
    name: 'Зерно', threshold: 4, eligibleDrinkIds: ['latte', 'espresso'], pointIds: ['point'],
  }), expect.any(String), null);
  expect(loyalty.changeLoyaltyStatus).toHaveBeenCalledWith(expect.objectContaining({ revision: 1 }), 'publish', expect.any(String));
  expect(button('Поставить на паузу')).toBeTruthy();
  expect(button('Применить изменения')).toBeUndefined();
  expect(document.body.textContent).toContain('Журнал');
  expect(onDirtyChange).toHaveBeenLastCalledWith(false);
});

test('a failed publication keeps the saved draft and retries without saving it again', async () => {
  await mount({ business, program: active });
  await type('stampIntervalHours', '5');
  loyalty.changeLoyaltyStatus.mockRejectedValueOnce(new Error('Нет связи'));
  await click(button('Применить изменения'));
  await click(button('Применить'));
  expect(document.querySelector('[role="alertdialog"] [role="alert"]')!.textContent).toBe('Нет связи');
  await click(button('Применить'));
  expect(loyalty.saveLoyaltyDraft).toHaveBeenCalledTimes(1);
  const [first, second] = loyalty.changeLoyaltyStatus.mock.calls;
  expect(second).toEqual(first);
  expect(first[0].draft).toMatchObject({ stampIntervalHours: 5, discountedAccrual: true, rewardValidityDays: 30 });
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
});

test('pausing keeps unsaved edits, and the next save uses the new revision', async () => {
  await mount({ business, program: active });
  await type('everyNth', '10');
  await click(button('Поставить на паузу'));
  await click(document.querySelector('[role="alertdialog"] button'));
  expect(loyalty.changeLoyaltyStatus).toHaveBeenCalledWith(expect.objectContaining({ revision: 4 }), 'pause', expect.any(String));
  expect(button('Возобновить')).toBeTruthy();
  expect(document.querySelector<HTMLInputElement>('input[name="everyNth"]')!.value).toBe('10');
  await click(button('Сохранить черновик'));
  expect(loyalty.saveLoyaltyDraft).toHaveBeenCalledWith('business', expect.objectContaining({ threshold: 9 }), expect.any(String),
    expect.objectContaining({ revision: 5, status: 'Paused' }));
});

test('a program changed elsewhere is never overwritten: the owner reloads it first', async () => {
  await mount({ business, program: active });
  await type('everyNth', '10');
  loyalty.saveLoyaltyDraft.mockRejectedValueOnce(new ApiRequestError(409, 'changed'));
  await click(button('Сохранить черновик'));
  expect(button('Сохранить черновик')!.disabled).toBe(true);
  loyalty.readLoyaltySetup.mockResolvedValue({ business, program: { ...active, revision: 9, draft: { ...draft, threshold: 7 } } });
  await click(button('Обновить программу'));
  expect(document.querySelector<HTMLInputElement>('input[name="everyNth"]')!.value).toBe('8');
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

test('a running program can be paused even when the menu has no drinks', async () => {
  jest.mocked(readOwnerMenu).mockResolvedValue({ loyaltyDrinks: [], missingLoyaltyDrinkIds: false } as never);
  await mount({ business, program: active });
  expect(document.querySelector('form')).toBeNull();
  expect(button('Поставить на паузу')).toBeTruthy();
});
