// Isolated browser fixture: no requests or mutations reach the production API.
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../../src/components/layout/AppLayout';
import { EditorialCollectionEditorPage } from '../../src/pages/EditorialCollectionEditorPage';
import { ThemeProvider } from '../../src/contexts/ThemeContext';
import { UserProvider } from '../../src/contexts/UserContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import { TokenManager } from '../../src/api/core/httpClient';
import type { EditorialEditor, EditorialShop } from '../../src/api/editorialCollections';
import '../../src/index.css';

const long = new URLSearchParams(location.search).has('long');
const storageKey = `coffeepeek-editorial-browser-fixture${long ? '-long' : ''}`;
const shops: EditorialShop[] = [
  { shopId: 'apostrof', name: 'Апостраф', address: 'улица Алибегова, 28', cityId: 'minsk', cityName: 'Минск', available: true, noteRu: 'Тихое место', noteBe: '' },
  { shopId: 'mroya', name: 'Мроя', address: 'просп. Независимости, 43', cityId: 'minsk', cityName: 'Минск', available: true, noteRu: 'Хороший фильтр', noteBe: '' },
  { shopId: 'river', name: 'River', address: 'улица Старовиленская, 6', cityId: 'minsk', cityName: 'Минск', available: true, noteRu: 'Гостевое зерно', noteBe: '' },
];
const count = long ? 18 : 3;
const items = Array.from({ length: count }, (_, index) => index < 3 ? shops[index] : { ...shops[0], shopId: `shop-${index}`, name: `Кофейня ${index + 1}` });
let editor: EditorialEditor = JSON.parse(localStorage.getItem(storageKey) || 'null') || {
  id: 'fixture', slug: 'minsk-morning', revision: 1, status: 'Draft', hasUnpublishedChanges: true,
  draftRevisionId: 'version-1', createdAtUtc: '2026-12-01T08:00:00Z', updatedAtUtc: '2026-12-01T08:00:00Z', updatedBy: 'fixture',
  draft: { id: 'version-1', number: 1, titleRu: 'Кофейное утро в Минске', titleBe: '', descriptionRu: 'Места для хорошего начала дня.', descriptionBe: '', scope: 'City', cityId: 'minsk', sortOrder: 0, items, visibleShopCount: items.length, totalShopCount: items.length, createdAtUtc: '2026-12-01T08:00:00Z' },
};
const token = 'e30.' + btoa(JSON.stringify({ sub: 'fixture', email: 'preview@example.test', roles: ['Admin'], exp: Math.floor(Date.now() / 1000) + 3600 })) + '.fixture';
const json = (data: unknown) => Response.json({ success: true, isSuccess: true, data });
window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
  const path = url.pathname.replace(/^\/backend/, '');
  const method = init?.method || 'GET';
  if (path === '/api/tokens') return json({ accessToken: token });
  if (path === '/api/admin/cities') return json([{ id: 'minsk', name: 'Минск' }]);
  if (path.endsWith('/shop-options')) return json({ items: shops.filter(shop => shop.name.toLowerCase().includes((url.searchParams.get('query') || '').toLowerCase())), nextCursor: null });
  if (path.endsWith('/history')) return json([{ id: 'event', action: 'Created', actorId: 'fixture', actorName: 'Редактор', revision: editor.revision, createdAtUtc: editor.createdAtUtc }]);
  if (path.endsWith('/editorial-collections/fixture')) {
    if (method === 'PUT') {
      const { draft } = JSON.parse(String(init?.body));
      editor = { ...editor, revision: editor.revision + 1, draftRevisionId: `version-${editor.revision + 1}`, draft: {
        ...editor.draft, ...draft, number: editor.draft.number + 1,
        items: draft.items.map((item: EditorialShop) => ({ ...items.find(shop => shop.shopId === item.shopId), ...item })),
      } };
      localStorage.setItem(storageKey, JSON.stringify(editor));
    }
    return json(editor);
  }
  return json({ items: [], totalCount: 0, totalItems: 0, pending: 0, pendingDuplicates: 0 });
};
TokenManager.setAccessToken(token);
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><ThemeProvider><UserProvider><ToastProvider>
    <MemoryRouter initialEntries={['/editorial-collections/fixture']}><Routes>
      <Route element={<AppLayout />}><Route path="/editorial-collections/:id" element={<EditorialCollectionEditorPage />} /></Route>
    </Routes></MemoryRouter>
  </ToastProvider></UserProvider></ThemeProvider></QueryClientProvider>,
);
