import { httpClient } from '../core/httpClient';
import { API_ENDPOINTS } from '../core/apiConfig';
import type { ApiResponse } from '../core/types';
import { mapEnumStatus, toPaginatedResult, type PaginatedResult } from './shared';

export type AuditEntityType = 'Shop' | 'CheckIn' | 'CommunityPost';
export type AuditAction = 'Approved' | 'Rejected' | 'Pending' | 'LeaderboardIncluded' | 'LeaderboardExcluded';

export interface ModerationAuditEntry {
  id: string;
  entityType: AuditEntityType;
  entityId: string;
  entityName: string;
  action: AuditAction;
  moderatorUserId: string;
  comment: string | null;
  createdAtUtc: string;
}

interface GetModerationAuditLogResponse {
  items: ModerationAuditEntry[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

function mapAuditEntry(entry: Record<string, unknown>): ModerationAuditEntry {
  return {
    id: String(entry.id),
    entityType: entry.entityType === 'Review' ? 'CheckIn' : mapEnumStatus<AuditEntityType>(entry.entityType as AuditEntityType | number, [
      'Shop',
      'CheckIn',
      'CommunityPost',
    ]),
    entityId: String(entry.entityId),
    entityName: String(entry.entityName),
    action: mapEnumStatus<AuditAction>(entry.action as AuditAction | number, [
      'Pending',
      'Approved',
      'Rejected',
      'LeaderboardIncluded',
      'LeaderboardExcluded',
    ]),
    moderatorUserId: String(entry.moderatorUserId),
    comment: entry.comment ? String(entry.comment) : null,
    createdAtUtc: String(entry.createdAtUtc),
  };
}

export async function getModerationAuditLog(
  params: {
    page?: number;
    pageSize?: number;
    entityType?: AuditEntityType;
    action?: AuditAction;
  } = {}
): Promise<ApiResponse<PaginatedResult<ModerationAuditEntry>>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  const response = await httpClient.get<GetModerationAuditLogResponse>(
    API_ENDPOINTS.ADMIN.AUDIT_MODERATION,
    { params: { ...params, ...(params.entityType === 'CheckIn' ? { entityType: 'Review' } : {}) } }
  );
  const raw = response.data as unknown as GetModerationAuditLogResponse;

  return {
    ...response,
    data: toPaginatedResult(
      (raw.items ?? []).map((item) => mapAuditEntry(item as unknown as Record<string, unknown>)),
      response.meta ?? { totalCount: raw.totalItems, totalPages: raw.totalPages, currentPage: raw.currentPage, pageSize: raw.pageSize },
      page,
      pageSize
    ),
  };
}
