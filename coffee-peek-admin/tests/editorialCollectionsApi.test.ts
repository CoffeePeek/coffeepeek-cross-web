jest.mock('../src/api/core/httpClient', () => ({
  httpClient: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));
import { httpClient } from '../src/api/core/httpClient';
import {
  commandEditorialCollection,
  findEditorialShops,
  getEditorialPreview,
  listEditorialCollections,
  saveEditorialCollection,
  uploadEditorialCover,
} from '../src/api/editorialCollections';
import { ApiRequestError } from '../src/api/core/types';
const draft = { titleRu: 'Утро', scope: 'Global' as const, sortOrder: 0, items: [] };
beforeEach(() => jest.clearAllMocks());

test('list uses server filters in one request; search uses the moderator candidate endpoint with cancellation', async () => {
  const response = { items: [], totalItems: 0, currentPage: 1, totalPages: 0, pageSize: 20 };
  jest
    .mocked(httpClient.get)
    .mockResolvedValueOnce({ data: response } as never)
    .mockResolvedValueOnce({ data: { items: [], nextCursor: null } } as never);
  const filters = { scope: 'Global' as const, page: 1, pageSize: 20 };
  expect(await listEditorialCollections(filters)).toBe(response);
  expect(httpClient.get).toHaveBeenNthCalledWith(1, '/api/admin/editorial-collections', {
    params: filters,
    signal: undefined,
    cache: 'no-store',
  });
  const signal = new AbortController().signal;
  await findEditorialShops('утро', 'city', 'cursor', signal);
  expect(httpClient.get).toHaveBeenNthCalledWith(2, '/api/admin/editorial-collections/shop-options', {
    params: { query: 'утро', cityId: 'city', cursor: 'cursor', limit: 20 },
    signal,
    cache: 'no-store',
  });
});
test('save and publish carry idempotency, exact base revision and explicit saved revision target', async () => {
  jest.mocked(httpClient.post).mockResolvedValue({ data: { id: 'id' } } as never);
  jest.mocked(httpClient.put).mockResolvedValue({ data: { id: 'id' } } as never);
  await saveEditorialCollection(undefined, draft, 'create-op');
  expect(httpClient.post).toHaveBeenCalledWith('/api/admin/editorial-collections', {
    draft,
    requestId: 'create-op',
  });
  await saveEditorialCollection('id', draft, 'save-op', 4);
  expect(httpClient.put).toHaveBeenCalledWith('/api/admin/editorial-collections/id', {
    draft,
    requestId: 'save-op',
    expectedRevision: 4,
  });
  await commandEditorialCollection('id', 'publish', 5, 'publish-op', 'saved-revision');
  expect(httpClient.post).toHaveBeenLastCalledWith('/api/admin/editorial-collections/id/publish', {
    expectedRevision: 5,
    requestId: 'publish-op',
    revisionId: 'saved-revision',
  });
  await commandEditorialCollection('id', 'show', 6, 'show-op');
  expect(httpClient.post).toHaveBeenLastCalledWith('/api/admin/editorial-collections/id/show', {
    expectedRevision: 6,
    requestId: 'show-op',
  });
});
test('preview is protected, uncached and distinct from public analytics routes', async () => {
  jest.mocked(httpClient.get).mockResolvedValueOnce({ data: { id: 'revision' } } as never);
  await getEditorialPreview('id', 'revision');
  expect(httpClient.get).toHaveBeenCalledWith('/api/admin/editorial-collections/id/preview', {
    params: { revisionId: 'revision' },
    signal: undefined,
    cache: 'no-store',
  });
});
test('conflicts retain structured request error and failed envelopes do not masquerade as success', async () => {
  const conflict = new ApiRequestError(409, 'Changed', undefined, 'REVISION_CONFLICT');
  jest
    .mocked(httpClient.put)
    .mockRejectedValueOnce(conflict)
    .mockResolvedValueOnce({ success: false, message: 'Rejected', data: null } as never);
  await expect(saveEditorialCollection('id', draft, 'save', 1)).rejects.toBe(conflict);
  await expect(saveEditorialCollection('id', draft, 'save', 1)).rejects.toThrow('Rejected');
});
test('cover uploads retain uncropped original and normalized crop with exact signed PUT headers', async () => {
  const file = new File(['source'], 'source.jpg', { type: 'image/jpeg' });
  const crop = { x: 0.1, y: 0.2, width: 0.8, height: 0.6 };
  const signal = new AbortController().signal;
  jest
    .mocked(httpClient.post)
    .mockResolvedValueOnce({
      data: [
        { photoId: 'photo', storageKey: 'editorial-covers/key', uploadUrl: 'https://storage.example/upload' },
      ],
    } as never);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = jest.fn().mockResolvedValue({ ok: true });
  try {
    expect(await uploadEditorialCover('id', file, crop, 'upload-op', signal)).toEqual({
      photoId: 'photo',
      storageKey: 'editorial-covers/key',
      contentType: file.type,
      sizeBytes: file.size,
    });
    expect(httpClient.post).toHaveBeenCalledWith(
      '/api/photos/editorial-collection-cover/id',
      [{ fileName: file.name, contentType: file.type, sizeBytes: file.size, crop, requestId: 'upload-op' }],
      { signal },
    );
    expect(fetch).toHaveBeenCalledWith('https://storage.example/upload', {
      method: 'PUT',
      body: file,
      signal,
      headers: { 'Content-Type': 'image/jpeg', 'x-amz-tagging': 'is_permanent=False' },
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('unselected optional filters are omitted rather than sent as invalid empty enum values', async () => {
  jest.mocked(httpClient.get).mockResolvedValueOnce({ data: { items: [] } } as never);
  await listEditorialCollections({ query: '', scope: '', status: '', cityId: '', page: 1, pageSize: 20 });
  expect(httpClient.get).toHaveBeenCalledWith('/api/admin/editorial-collections', {
    params: { page: 1, pageSize: 20 },
    signal: undefined,
    cache: 'no-store',
  });
});
