jest.mock('../src/api/core/apiConfig', () => ({
  API_ENDPOINTS: { ADMIN: { OPERATIONAL_LOGS: '/api/admin/logs', OPERATIONAL_LOG_RESOLUTION: '/api/admin/logs/resolution', OPERATIONAL_LOGS_EXPORT: '/api/admin/logs/export' } },
  buildUrlWithParams: jest.fn(() => '/api/admin/logs/export?snapshot'),
}));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), getBlob: jest.fn(), put: jest.fn() } }));

import { buildUrlWithParams } from '../src/api/core/apiConfig';
import { httpClient } from '../src/api/core/httpClient';
import { collectOpenOperationalLogIds, getOperationalLogs, OperationalLogResolutionError, setOperationalLogResolutions } from '../src/api/operationalLogs';

beforeEach(() => jest.clearAllMocks());

test('all matching errors are selected from one export snapshot, retaining filters and removing pagination', async () => {
  const entries = [
    { id: 'one', level: 'Error' }, { id: 'two', level: 'Fatal' }, { id: 'one', level: 'Error' },
    { id: 'resolved', level: 'Error', resolution: { resolvedAtUtc: '2026-12-18T10:00:00Z' } },
    { id: 'event', level: 'Information' },
  ];
  jest.mocked(httpClient.getBlob).mockResolvedValue(new Blob(['\uFEFF' + entries.map(entry => JSON.stringify(entry)).join('\r\n') + '\n']));
  const signal = new AbortController().signal;
  expect(await collectOpenOperationalLogIds({ service: 'media', q: 'timeout', level: 'Error', resolution: 'resolved',
    from: '2026-12-17T10:00:00Z', to: '2026-12-18T10:00:00Z', sort: 'asc', page: 4, pageSize: 50 }, signal)).toEqual(['one', 'two']);
  expect(buildUrlWithParams).toHaveBeenLastCalledWith('/api/admin/logs/export', {
    service: 'media', q: 'timeout', level: 'Error', resolution: 'open',
    from: '2026-12-17T10:00:00Z', to: '2026-12-18T10:00:00Z', sort: 'asc', format: 'jsonl',
  });
  expect(httpClient.getBlob).toHaveBeenCalledWith('/api/admin/logs/export?snapshot', signal);
});

test('an aborted selection cannot publish IDs from an export that finishes late', async () => {
  const controller = new AbortController();
  jest.mocked(httpClient.getBlob).mockResolvedValue(new Blob(['{"id":"late","level":"Error"}']));
  controller.abort();
  await expect(collectOpenOperationalLogIds({}, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
});

test('a snapshot missing error IDs fails rather than claiming that all errors were selected', async () => {
  jest.mocked(httpClient.getBlob).mockResolvedValue(new Blob(['{"id":"one","level":"Error"}\n{"level":"Error"}']));
  await expect(collectOpenOperationalLogIds({}, new AbortController().signal)).rejects.toThrow('нет идентификатора');
});

test('large selections use unique IDs and batches within the backend limit of 200', async () => {
  const ids = Array.from({ length: 451 }, (_, index) => `error-${index}`);
  jest.mocked(httpClient.put).mockResolvedValue({ message: '', data: undefined });
  const progress = jest.fn();
  await setOperationalLogResolutions([...ids, ids[0]], true, progress);
  expect(jest.mocked(httpClient.put).mock.calls.map(call => call[1])).toEqual([
    { ids: ids.slice(0, 200), resolved: true }, { ids: ids.slice(200, 400), resolved: true }, { ids: ids.slice(400), resolved: true },
  ]);
  expect(progress.mock.calls).toEqual([[200, 451], [400, 451], [451, 451]]);
});

test('partial failure reports committed IDs and stops before the next batch; the remainder can be retried', async () => {
  const ids = Array.from({ length: 451 }, (_, index) => `error-${index}`);
  const cause = new Error('Сервис недоступен');
  jest.mocked(httpClient.put).mockResolvedValueOnce({ message: '', data: undefined }).mockRejectedValueOnce(cause);
  const progress = jest.fn();
  let failure: OperationalLogResolutionError | undefined;
  try { await setOperationalLogResolutions(ids, true, progress); } catch (reason) { failure = reason as OperationalLogResolutionError; }
  expect(failure).toBeInstanceOf(OperationalLogResolutionError);
  expect(failure?.completedIds).toEqual(ids.slice(0, 200));
  expect(failure?.cause).toBe(cause);
  expect(httpClient.put).toHaveBeenCalledTimes(2);
  expect(progress.mock.calls).toEqual([[200, 451]]);
  jest.mocked(httpClient.put).mockClear().mockResolvedValue({ message: '', data: undefined });
  await setOperationalLogResolutions(ids.filter(id => !failure!.completedIds.includes(id)), true);
  expect(jest.mocked(httpClient.put).mock.calls.map(call => (call[1] as { ids: string[] }).ids)).toEqual([ids.slice(200, 400), ids.slice(400)]);
});

test('list requests can be cancelled when filters change; empty selections never write', async () => {
  const signal = new AbortController().signal;
  jest.mocked(httpClient.get).mockResolvedValue({ message: '', data: { items: [], total: 0 } });
  await getOperationalLogs({ level: 'Error', page: 2 }, signal);
  expect(httpClient.get).toHaveBeenCalledWith('/api/admin/logs', { params: { level: 'Error', page: 2 }, cache: 'no-store', signal });
  await setOperationalLogResolutions([], true);
  expect(httpClient.put).not.toHaveBeenCalled();
});
