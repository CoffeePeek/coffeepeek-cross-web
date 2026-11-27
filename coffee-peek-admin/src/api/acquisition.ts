import { httpClient } from './core/httpClient';

export type Destination = { kind: 'home' } | { kind: 'catalog'; catalog: 'shops' | 'roasters' | 'coffees' }
  | { kind: 'entity'; entityType: 'coffee_shop' | 'roaster' | 'coffee' | 'user'; slug: string } | { kind: 'check_in'; id: string };
export interface Publisher { id: string; source: string; name: string; profileUrl: string | null; state: 'active' | 'archived'; revision: number }
export interface Campaign { id: string; code: string; name: string; state: 'active' | 'archived'; revision: number }
export interface AcquisitionLink {
  id: string; title: string; publicUrl: string; kind: 'marketing' | 'user_share'; canonicalPath: string;
  destination: Destination; sourceSnapshot: { source: string; medium: string; placement: string | null; publisherAccountId: string | null; campaignId: string | null };
  state: 'active' | 'archived' | 'revoked'; trackingEnabled: boolean; revision: number; createdAtUtc: string; expiresAtUtc: string | null;
}
export interface Page<T> { items: T[]; totalItems: number; totalPages: number; currentPage: number; pageSize: number }
export interface AcquisitionOptions { sources: { code: string; allowedMedia: string[] }[]; media: string[]; placements: string[]; destinationKinds: string[]; reporting: { linkStatsEnabled: boolean; downloadClicksAvailable: boolean } }
export interface CreateLink { title: string; source: string; medium: string; placement: string; destination: Destination; publisherAccountId?: string; campaignId?: string; expiresAtUtc?: string }
const root = '/api/admin/v1/';
const create = async <T>(resource: string, body: unknown, key: string) => (await httpClient.post<T>(root + resource, body, { headers: { 'Idempotency-Key': key } })).data;
const patch = async <T>(resource: string, id: string, body: unknown, revision: number) =>
  (await httpClient.patch<T>(`${root}${resource}/${id}`, body, { headers: { 'If-Match': `"${revision}"` } })).data;
export const acquisition = {
  options: async (signal?: AbortSignal) => (await httpClient.get<AcquisitionOptions>(root + 'acquisition-options', { signal })).data,
  links: async (params: Record<string, unknown>, signal?: AbortSignal) => (await httpClient.get<Page<AcquisitionLink>>(root + 'acquisition-links', { params, signal })).data,
  publishers: async (params: Record<string, unknown>, signal?: AbortSignal) => (await httpClient.get<Page<Publisher>>(root + 'acquisition-publishers', { params, signal })).data,
  campaigns: async (params: Record<string, unknown>, signal?: AbortSignal) => (await httpClient.get<Page<Campaign>>(root + 'acquisition-campaigns', { params, signal })).data,
  createLink: (body: CreateLink, key: string) => create<AcquisitionLink>('acquisition-links', body, key),
  createPublisher: (body: { source: string; name: string; profileUrl?: string }, key: string) => create<Publisher>('acquisition-publishers', body, key),
  createCampaign: (body: { code: string; name: string }, key: string) => create<Campaign>('acquisition-campaigns', body, key),
  patchLink: (link: AcquisitionLink, body: { title?: string; state?: AcquisitionLink['state']; trackingEnabled?: boolean }) => patch<AcquisitionLink>('acquisition-links', link.id, body, link.revision),
  patchPublisher: (item: Publisher, body: { name?: string; profileUrl?: string | null; state?: Publisher['state'] }) => patch<Publisher>('acquisition-publishers', item.id, body, item.revision),
  patchCampaign: (item: Campaign, body: { name?: string; state?: Campaign['state'] }) => patch<Campaign>('acquisition-campaigns', item.id, body, item.revision),
};

export function acquisitionError(error: unknown): string {
  const status = (error as { status?: number })?.status;
  if (status === 412) return 'Запись изменена другим администратором. Обновите список и повторите изменение.';
  if (status === 409) return 'Операция уже выполнена или её параметры изменились. Обновите список перед повтором.';
  if (status === 429) return 'Слишком много запросов. Повторите через некоторое время.';
  return error instanceof Error ? error.message : 'Не удалось сохранить. Повторите запрос.';
}
