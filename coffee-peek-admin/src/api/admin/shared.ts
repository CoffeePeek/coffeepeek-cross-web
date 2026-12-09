import type { PaginatedMeta } from '../core/types';

export type ModerationStatus = 'Pending' | 'Approved' | 'Rejected';

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ListParams {
  status?: ModerationStatus;
  page?: number;
  pageSize?: number;
  search?: string;
}

export function formatTimeSpan(value: string | undefined): string {
  if (!value) return '';
  return value.substring(0, 5);
}

export function toBackendTime(value: string): string {
  if (!value) return '00:00:00';
  const [hours = '00', minutes = '00'] = value.split(':');
  return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}:00`;
}

export function toPaginatedResult<T>(
  items: T[],
  meta: PaginatedMeta | undefined,
  fallbackPage: number,
  fallbackPageSize: number
): PaginatedResult<T> {
  return {
    items,
    totalCount: meta?.totalCount ?? items.length,
    totalPages: meta?.totalPages ?? 1,
    page: meta?.currentPage ?? fallbackPage,
    pageSize: meta?.pageSize ?? fallbackPageSize,
  };
}

export function mapEnumStatus<T extends string>(value: T | number | undefined, labels: string[]): T {
  if (value === undefined || value === null) return labels[0] as T;
  if (typeof value === 'string') return value as T;
  return (labels[value] ?? labels[0]) as T;
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return undefined;
}

export function pickNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return undefined;
}

export function unwrapAdminList<T>(data: unknown, key: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (!data || typeof data !== 'object') return [];

  const record = data as Record<string, unknown>;
  const byLower = new Map(Object.entries(record).map(([k, v]) => [k.toLowerCase(), v]));
  const candidates = [key, 'items', 'sessions', 'usersessions', 'refreshsessions', 'tokens'];

  for (const candidate of candidates) {
    const nested = byLower.get(candidate.toLowerCase());
    if (Array.isArray(nested)) return nested as T[];
  }

  return [];
}
