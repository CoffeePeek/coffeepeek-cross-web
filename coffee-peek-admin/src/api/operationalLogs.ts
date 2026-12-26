import { API_ENDPOINTS, buildUrlWithParams } from './core/apiConfig';
import { httpClient } from './core/httpClient';

export type OperationalLogResolutionFilter = 'open' | 'resolved';

export interface OperationalLogEntry {
  id?: string | null;
  resolution?: {
    resolvedAtUtc: string;
    resolvedBy: string;
  } | null;
  timestampUtc: string;
  service: string;
  level: string;
  category: string | null;
  eventId: number | null;
  message: string;
  exception: string | null;
  correlationId: string | null;
  traceId: string | null;
}

export interface OperationalLogPage {
  items: OperationalLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OperationalLogSearch {
  service?: string;
  level?: string;
  resolution?: OperationalLogResolutionFilter;
  q?: string;
  from?: string;
  to?: string;
  sort?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function getOperationalLogs(search: OperationalLogSearch, signal?: AbortSignal) {
  return httpClient.get<OperationalLogPage>(API_ENDPOINTS.ADMIN.OPERATIONAL_LOGS, {
    params: search,
    cache: 'no-store',
    signal,
  });
}

export function setOperationalLogResolution(ids: string[], resolved: boolean) {
  return httpClient.put<void>(API_ENDPOINTS.ADMIN.OPERATIONAL_LOG_RESOLUTION, { ids, resolved });
}

export function downloadOperationalLogs(search: OperationalLogSearch, format: 'csv' | 'jsonl', signal?: AbortSignal) {
  const { page: _page, pageSize: _pageSize, ...filters } = search;
  const url = buildUrlWithParams(API_ENDPOINTS.ADMIN.OPERATIONAL_LOGS_EXPORT, { ...filters, format });
  return httpClient.getBlob(url, signal);
}

/** Export gives one snapshot across all pages; new occurrences won't join the selected IDs. */
export async function collectOpenOperationalLogIds(search: OperationalLogSearch, signal: AbortSignal): Promise<string[]> {
  const blob = await downloadOperationalLogs({ ...search, resolution: 'open' }, 'jsonl', signal);
  const text = await blob.text();
  signal.throwIfAborted();
  const ids = new Set<string>();
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line) as OperationalLogEntry;
    if (entry.resolution || !['Error', 'Fatal'].includes(entry.level)) continue;
    if (typeof entry.id !== 'string' || !entry.id.trim()) throw new Error('В ответе сервера нет идентификатора ошибки. Обновите список.');
    ids.add(entry.id);
  }
  return [...ids];
}

export class OperationalLogResolutionError extends Error {
  constructor(readonly completedIds: string[], readonly cause: unknown) {
    super('Не удалось изменить статус всех выбранных ошибок');
    this.name = 'OperationalLogResolutionError';
  }
}

/** The backend accepts at most 200 IDs and commits each batch atomically. */
export async function setOperationalLogResolutions(
  ids: string[], resolved: boolean, onProgress?: (completed: number, total: number) => void,
): Promise<void> {
  const uniqueIds = [...new Set(ids)];
  const completedIds: string[] = [];
  try {
    for (let offset = 0; offset < uniqueIds.length; offset += 200) {
      const batch = uniqueIds.slice(offset, offset + 200);
      await setOperationalLogResolution(batch, resolved);
      completedIds.push(...batch);
      onProgress?.(completedIds.length, uniqueIds.length);
    }
  } catch (failure) {
    throw new OperationalLogResolutionError(completedIds, failure);
  }
}
