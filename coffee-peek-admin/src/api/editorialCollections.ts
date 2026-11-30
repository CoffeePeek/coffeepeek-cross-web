import { httpClient } from './core/httpClient';
import type { ApiResponse, PaginatedResponse } from './core/types';

export type EditorialStatus = 'Draft' | 'Published' | 'Hidden';
export type EditorialScope = 'City' | 'Global';
export interface EditorialCover {
  photoId: string;
  url: string;
  thumbnailUrl?: string | null;
  sourceUrl?: string | null;
}
export interface EditorialShop {
  shopId: string;
  slug?: string | null;
  name: string;
  address?: string | null;
  cityId?: string | null;
  cityName?: string | null;
  available: boolean;
  unavailableReason?: string | null;
  coverUrl?: string | null;
  rating?: number | null;
  checkInCount?: number;
  isOpen?: boolean | null;
  noteRu?: string | null;
  noteBe?: string | null;
}
export interface EditorialRevision {
  id: string;
  number: number;
  titleRu: string;
  titleBe?: string | null;
  descriptionRu?: string | null;
  descriptionBe?: string | null;
  scope: EditorialScope;
  cityId?: string | null;
  cityName?: string | null;
  sortOrder: number;
  cover?: EditorialCover | null;
  items: EditorialShop[];
  visibleShopCount: number;
  totalShopCount: number;
  createdAtUtc: string;
}
export interface EditorialIdentity {
  id: string;
  slug: string;
  status: EditorialStatus;
  revision: number;
  draftRevisionId: string;
  publishedRevisionId?: string | null;
  hasUnpublishedChanges: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
  updatedBy: string;
}
export interface EditorialEditor extends EditorialIdentity {
  draft: EditorialRevision;
  published?: EditorialRevision | null;
}
export interface EditorialSummary extends EditorialIdentity {
  titleRu: string;
  titleBe?: string | null;
  scope: EditorialScope;
  cityId?: string | null;
  cityName?: string | null;
  sortOrder: number;
  cover?: EditorialCover | null;
  visibleShopCount: number;
  totalShopCount: number;
}
export interface EditorialCoverUpload {
  photoId: string;
  storageKey: string;
  contentType: string;
  sizeBytes?: number;
}
export interface EditorialDraftInput {
  titleRu: string;
  titleBe?: string | null;
  descriptionRu?: string | null;
  descriptionBe?: string | null;
  scope: EditorialScope;
  cityId?: string | null;
  sortOrder: number;
  items: { shopId: string; noteRu?: string | null; noteBe?: string | null }[];
  coverUpload?: EditorialCoverUpload;
  removeCover?: boolean;
}
export interface EditorialFilters {
  query?: string;
  status?: EditorialStatus | '';
  scope?: EditorialScope | '';
  cityId?: string;
  page: number;
  pageSize: number;
}
export interface EditorialShopOption {
  shopId: string;
  slug?: string;
  name: string;
  address?: string | null;
  cityId?: string | null;
  cityName?: string | null;
  coverUrl?: string | null;
}
export interface EditorialHistoryEntry {
  id: string;
  action: string;
  actorId: string;
  actorName?: string | null;
  createdAtUtc: string;
  revision: number;
  fromRevisionId?: string | null;
  toRevisionId?: string | null;
}
export interface EditorialCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}
const base = '/api/admin/editorial-collections';
const path = (id: string) => `${base}/${encodeURIComponent(id)}`;
function unwrap<T>(response: ApiResponse<T>): T {
  if (response.success === false || response.isSuccess === false || response.data == null) {
    throw new Error(response.message || 'Не удалось получить данные подборки');
  }
  return response.data;
}
export async function listEditorialCollections(filters: EditorialFilters, signal?: AbortSignal) {
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '' && value != null),
  );
  return unwrap(
    await httpClient.get<PaginatedResponse<EditorialSummary>>(base, { params, signal, cache: 'no-store' }),
  );
}
export async function getEditorialCollection(id: string, signal?: AbortSignal) {
  return unwrap(await httpClient.get<EditorialEditor>(path(id), { signal, cache: 'no-store' }));
}
export async function saveEditorialCollection(
  id: string | undefined,
  draft: EditorialDraftInput,
  requestId: string,
  expectedRevision?: number,
) {
  return unwrap(
    id
      ? await httpClient.put<EditorialEditor>(path(id), { requestId, expectedRevision, draft })
      : await httpClient.post<EditorialEditor>(base, { requestId, draft }),
  );
}
export async function commandEditorialCollection(
  id: string,
  command: 'publish' | 'hide' | 'show',
  expectedRevision: number,
  requestId: string,
  revisionId?: string,
) {
  return unwrap(
    await httpClient.post<EditorialEditor>(`${path(id)}/${command}`, {
      expectedRevision,
      requestId,
      ...(revisionId ? { revisionId } : {}),
    }),
  );
}
export async function getEditorialHistory(id: string, signal?: AbortSignal) {
  return unwrap(
    await httpClient.get<EditorialHistoryEntry[]>(`${path(id)}/history`, { signal, cache: 'no-store' }),
  );
}
export async function getEditorialPreview(id: string, revisionId?: string, signal?: AbortSignal) {
  return unwrap(
    await httpClient.get<EditorialRevision>(`${path(id)}/preview`, {
      params: { revisionId },
      signal,
      cache: 'no-store',
    }),
  );
}
export async function findEditorialShops(
  query: string,
  cityId?: string,
  cursor?: string,
  signal?: AbortSignal,
) {
  return unwrap(
    await httpClient.get<{ items: EditorialShopOption[]; nextCursor?: string | null }>(
      `${base}/shop-options`,
      {
        params: { query, cityId, cursor, limit: 20 },
        signal,
        cache: 'no-store',
      },
    ),
  );
}
export async function uploadEditorialCover(
  id: string,
  file: File,
  crop: EditorialCrop,
  requestId: string,
  signal?: AbortSignal,
): Promise<EditorialCoverUpload> {
  const slots = unwrap(
    await httpClient.post<{ photoId: string; uploadUrl: string; storageKey: string }[]>(
      `/api/photos/editorial-collection-cover/${encodeURIComponent(id)}`,
      [{ fileName: file.name, contentType: file.type, sizeBytes: file.size, crop, requestId }],
      { signal },
    ),
  );
  const slot = slots[0];
  if (!slot?.photoId || !slot?.uploadUrl || !slot?.storageKey)
    throw new Error('Сервер не выдал адрес загрузки обложки');
  const response = await fetch(slot.uploadUrl, {
    method: 'PUT',
    body: file,
    signal,
    headers: { 'Content-Type': file.type, 'x-amz-tagging': 'is_permanent=False' },
  });
  if (!response.ok) throw new Error(`Не удалось загрузить обложку (${response.status})`);
  return { photoId: slot.photoId, storageKey: slot.storageKey, contentType: file.type, sizeBytes: file.size };
}
