jest.mock('../src/api/loyalty', () => ({ readLoyaltySetup: jest.fn(), readPrintedQr: jest.fn() }));
jest.mock('../src/components/owner/LoyaltyBaristas', () => ({ LoyaltyBaristas: () => 'BARISTAS' }));
jest.mock('../src/components/owner/OwnerQrPanel.css', () => ({}), { virtual: true });
jest.mock('../src/utils/qrPoster', () => ({ ...jest.requireActual('../src/utils/qrPoster'), drawPoster: jest.fn() }));
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';
import { MemoryRouter } from 'react-router-dom';
import * as api from '../src/api/loyalty';
import { imagePdf } from '../src/utils/imagePdf';
import * as poster from '../src/utils/qrPoster';

const loyalty = jest.mocked(api);
const draw = jest.mocked(poster.drawPoster);
const rule = {
  threshold: 6, eligibleDrinkIds: ['latte'], rewardDrinkIds: ['latte'], pointIds: ['point'], discountedAccrual: false, rewardValidityDays: 90,
  benefitKind: 'FreeDrink', discountPercent: null, stampIntervalHours: 3, printedQrStamps: true, stampValidityDays: null,
} as const;
const program = (over: object = {}) => ({
  businessId: 'business', programId: 'program', name: 'Кофе', status: 'Active', revision: 1,
  draft: { ...rule, name: 'Кофе', threshold: 9 }, publishedRule: rule, ...over,
}) as unknown as api.LoyaltyProgram;
const url = 'https://coffeepeek.by/coffee-shops/zerno?checkin=1&qr=AQAAAAB4c3l6dGVzdGNvZGUxMjM0';
let dom: JSDOM, client: QueryClient, root: ReturnType<typeof import('react-dom/client').createRoot>;

beforeEach(() => {
  jest.resetAllMocks();
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  dom.window.print = jest.fn();
  URL.createObjectURL = jest.fn(() => 'blob:sheet');
  URL.revokeObjectURL = jest.fn();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
  loyalty.readPrintedQr.mockResolvedValue({ shopName: 'Зерно', url });
  draw.mockResolvedValue(new Blob(['jpeg']));
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); dom.window.close(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
async function mount(shop: object = {}) {
  const { OwnerQrPanel } = require('../src/components/owner/OwnerQrPanel');
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null,
    createElement(OwnerQrPanel, { accountId: 'owner', shop: { id: 'shop', name: 'Зерно', publicSlug: 'zerno', status: 'Active', isHidden: false, ...shop } })))));
  await settle();
}
const button = (text: string) => [...document.querySelectorAll('button')].find((node) => node.textContent === text);
const text = () => document.body.textContent!;

test('the sheet promises only what the printed QR gives now', () => {
  expect(poster.posterBenefit(program())).toBe('Каждый 7-й напиток бесплатно');
  expect(poster.posterBenefit(program({ publishedRule: { ...rule, benefitKind: 'PermanentDiscount', threshold: 1, discountPercent: 15 } }))).toBe('Постоянная скидка 15%');
  expect(poster.posterBenefit(program({ publishedRule: { ...rule, printedQrStamps: false } }))).toBeNull();
  expect(poster.posterBenefit(program({ status: 'Paused' }))).toBeNull();
  expect(poster.posterBenefit(program({ status: 'Draft', publishedRule: null }))).toBeNull();
  expect(poster.posterBenefit(null)).toBeNull();
});

test('works without a program and prints the chosen size', async () => {
  loyalty.readLoyaltySetup.mockResolvedValue({ business: null, program: null });
  await mount();
  expect(draw).toHaveBeenLastCalledWith({ url, shopName: 'Зерно', benefit: null }, 'A4');
  expect(text()).not.toContain('Написать о выгоде');
  await act(async () => document.querySelectorAll<HTMLInputElement>('input[type="radio"]')[2].click());
  await settle();
  expect(draw).toHaveBeenLastCalledWith(expect.anything(), 'A6');
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  expect(document.querySelector('body > .qr-print style')!.textContent).toContain('size: 105mm 148mm');
  await act(async () => button('Напечатать')!.click());
  expect(dom.window.print).toHaveBeenCalledTimes(1);
});

test('the owner can leave the benefit out', async () => {
  loyalty.readLoyaltySetup.mockResolvedValue({ business: null, program: program() });
  await mount();
  expect(draw).toHaveBeenLastCalledWith(expect.objectContaining({ benefit: 'Каждый 7-й напиток бесплатно' }), 'A4');
  await act(async () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  await settle();
  expect(draw).toHaveBeenLastCalledWith(expect.objectContaining({ benefit: null }), 'A4');
});

test('says when the printed QR gives no stamp, and survives a failed program', async () => {
  loyalty.readLoyaltySetup.mockResolvedValue({ business: null, program: program({ publishedRule: { ...rule, printedQrStamps: false } }) });
  await mount();
  expect(text()).toContain('штамп не поставит');
  await act(async () => root.unmount());
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
  loyalty.readLoyaltySetup.mockRejectedValue(new Error('Нет связи'));
  await mount();
  expect(document.querySelector('[role="alert"]')!.textContent).toContain('без текста о выгоде');
  expect(button('Скачать PDF')!.disabled).toBe(false);
});

test('a failed drawing is shown and cannot be printed; a hidden café has no QR', async () => {
  loyalty.readLoyaltySetup.mockResolvedValue({ business: null, program: null });
  draw.mockRejectedValue(new Error('Браузер не смог подготовить лист.'));
  await mount();
  expect(document.querySelector('[role="alert"]')!.textContent).toBe('Браузер не смог подготовить лист.');
  expect(button('Напечатать')!.disabled).toBe(true);
  loyalty.readPrintedQr.mockClear();
  await mount({ isHidden: true });
  expect(text()).toContain('только для открытой кофейни');
});

test('the PDF has exact offsets and the paper size', async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0x00, 0x80, 0xff, 0xd9]);
  const bytes = Buffer.from(await imagePdf(jpeg, { width: 2, height: 3 }, { width: 210, height: 297 }).arrayBuffer());
  const pdf = bytes.toString('latin1');
  expect(pdf).toContain('/MediaBox [0 0 595.28 841.89]');
  expect(bytes.includes(Buffer.from(jpeg))).toBe(true);
  const table = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  expect(pdf.slice(table, table + 8)).toBe('xref\n0 6');
  const offsets = [...pdf.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
  expect(offsets.map((offset) => pdf.slice(offset, offset + 7))).toEqual([1, 2, 3, 4, 5].map((id) => `${id} 0 obj`));
});

test('baristas can be added only once the café has its own program', async () => {
  loyalty.readLoyaltySetup.mockResolvedValue({ business: null, program: null });
  await mount();
  expect(text()).toContain('сначала сохраните программу лояльности');
  expect(text()).not.toContain('BARISTAS');
  await act(async () => root.unmount());
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
  client.clear();
  loyalty.readLoyaltySetup.mockResolvedValue({ business: { businessId: 'b', shopIds: ['shop'], pointIds: ['p'] }, program: program() });
  await mount();
  expect(text()).toContain('BARISTAS');
  await act(async () => root.unmount());
  root = require('react-dom/client').createRoot(document.getElementById('root')!);
  client.clear();
  loyalty.readLoyaltySetup.mockResolvedValue({ business: { businessId: 'b', shopIds: ['shop', 'other'], pointIds: ['p', 'q'] }, program: null, blocked: 'Сеть' });
  await mount();
  expect(text()).not.toContain('BARISTAS');
});
