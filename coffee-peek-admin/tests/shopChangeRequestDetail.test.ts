jest.mock('../src/api/core/apiConfig', () => ({ API_BASE_URL: '', API_ENDPOINTS: {} }));
jest.mock('../src/api/shopChangeRequests', () => ({ getShopChangeRequest: jest.fn(), reviewShopChangeRequest: jest.fn(), updateShopChangeRequest: jest.fn() }));
jest.mock('../src/api/users', () => ({ getUserPublicProfile: jest.fn(async () => ({ data: { userName: 'owner' } })) }));
jest.mock('../src/api/catalogs', () => ({ getShopTags: jest.fn(async () => ({ data: [{ id: 'tag-1', slug: 'filter', name: 'Фильтр' }] })) }));
jest.mock('../src/api/menu', () => ({ getMenuDrinks: jest.fn(async () => ({ data: [] })), getPublishedShopMenu: jest.fn() }));
jest.mock('../src/components/PublishedShopLink', () => ({ PublishedShopLink: () => 'Утро' }));
const mockShowToast = jest.fn();
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: mockShowToast }) }));
jest.mock('../src/contexts/UserContext', () => ({ useUser: () => ({ isAdmin: false }) }));
jest.mock('../src/hooks/useCatalogs', () => ({ useCatalogs: () => ({ data: undefined }) }));
for (const name of ['Input', 'NativeSelect', 'Textarea', 'DataTable'])
  jest.doMock(`@/src/components/ui/${name}`, () => jest.requireActual(`../src/components/ui/${name}`), { virtual: true });

import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';
import { getShopChangeRequest, reviewShopChangeRequest, updateShopChangeRequest, type ShopChangeRequestDto } from '../src/api/shopChangeRequests';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const base = {
  id: 'request', shopId: 'shop', submittedByUserId: 'user', status: 'Pending', reviewedByUserId: null, reviewedAtUtc: null,
  rejectionReason: null, createdAtUtc: '2026-12-25T00:00:00Z', updatedAtUtc: null,
} as const;

async function mount(request: ShopChangeRequestDto) {
  jest.mocked(getShopChangeRequest).mockResolvedValue({ data: request } as never);
  jest.mocked(updateShopChangeRequest).mockResolvedValue({ data: request } as never);
  jest.mocked(reviewShopChangeRequest).mockResolvedValue({ data: request } as never);
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/shop-change-requests/request', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'getComputedStyle', 'CustomEvent', 'Event'])
    Object.defineProperty(globalThis, key, { value: key === 'window' ? dom.window : (dom.window as never)[key], configurable: true, writable: true });
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const { MemoryRouter, Route, Routes } = await import('react-router-dom');
  const { ShopChangeRequestDetailPage } = await import('../src/pages/ShopChangeRequestDetailPage');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => {
    root.render(createElement(QueryClientProvider, { client }, createElement(MemoryRouter, { initialEntries: ['/r/request'] },
      createElement(Routes, null, createElement(Route, { path: '/r/:id', element: createElement(ShopChangeRequestDetailPage) }), createElement(Route, { path: '*', element: 'queue' })))));
    await settle();
  });
  const click = async (scope: string, label: string) => act(async () => {
    const button = [...dom.window.document.querySelectorAll<HTMLButtonElement>(`${scope} button`)].find((item) => item.textContent === label);
    if (!button) throw new Error(`No button «${label}»`);
    button.click();
    await settle();
  });
  return { document: dom.window.document, click, close: async () => { await act(async () => root.unmount()); client.clear(); dom.window.close(); } };
}

beforeEach(() => jest.clearAllMocks());

test('an owner editorial proposal is readable and approved as sent, without the edit the backend refuses', async () => {
  const page = await mount({ ...base, section: 'OwnerEditorial', payload: { ownerEditorial: {
    baseline: { coffeeWave: 2, tagIds: [] }, proposed: { coffeeWave: 4, tagIds: ['tag-1'] },
  } } });
  const text = page.document.body.textContent;
  expect(text).toContain('Волна и редакционные теги');
  expect(text).toContain('4-я волна');
  expect(text).toContain('Фильтр');
  expect(text).not.toContain('Сохранить исправления');
  await page.click('#root', 'Одобрить и применить');
  await page.click('[role="alertdialog"]', 'Одобрить и применить');
  expect(updateShopChangeRequest).not.toHaveBeenCalled();
  expect(reviewShopChangeRequest).toHaveBeenCalledWith('request', 'Approved', null);
  await page.close();
});

test('editable sections still save corrections before approval', async () => {
  const page = await mount({ ...base, section: 'Description', payload: { description: 'Новое описание' } });
  await page.click('#root', 'Одобрить и применить');
  await page.click('[role="alertdialog"]', 'Одобрить и применить');
  expect(updateShopChangeRequest).toHaveBeenCalledWith('request', { section: 'Description', payload: { description: 'Новое описание' } });
  expect(reviewShopChangeRequest).toHaveBeenCalledWith('request', 'Approved', null);
  await page.close();
});
