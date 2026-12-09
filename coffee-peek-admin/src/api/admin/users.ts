import { httpClient } from '../core/httpClient';
import { API_ENDPOINTS } from '../core/apiConfig';
import type { ApiResponse } from '../core/types';
import { toPaginatedResult, unwrapAdminList, type PaginatedResult } from './shared';

export type UserRole = 'User' | 'Moderator' | 'Admin' | 'Owner' | 'Employee' | 'Roaster';
export type UserActivityFilter = 'Last24Hours' | 'Last7Days' | 'Last30Days' | 'OlderThan30Days' | 'Unknown';
export type AdminUserActivityPeriod = 'all' | 'week' | 'month';
export type AdminUserSortKey = 'createdAtUtc' | 'homeCheckIns' | 'shopCheckIns' | 'addedShops' | 'addedRoasters' | 'edits';

export interface AdminUserActivity {
  homeCheckIns: number;
  shopCheckIns: number;
  addedShops: number;
  addedRoasters: number;
  edits: number;
}

export interface AdminUserActivityWindow {
  period: AdminUserActivityPeriod;
  startsAtUtc: string | null;
  endsAtUtc: string | null;
  timeZone: string;
  asOfUtc: string;
}

export interface AdminUser {
  id: string;
  userName: string;
  email: string;
  roles: UserRole[];
  about?: string | null;
  createdAtUtc: string;
  lastActiveAtUtc: string | null;
  avatarUrl?: string | null;
  checkInCount: number;
  addedShopsCount: number;
  isBlocked: boolean;
  activity?: AdminUserActivity | null;
}

export interface AdminUsersPage extends PaginatedResult<AdminUser> {
  activityPeriod: AdminUserActivityWindow | null;
}

export interface UserStats {
  totalUsers: number;
  activeUsers: number;
  blockedUsers: number;
  registeredToday: number;
  usersByRole: Record<string, number>;
}

export interface UpdateUserRoleRequest {
  role: UserRole;
}

export interface UserSession {
  id: string;
  deviceName?: string;
  ipAddress?: string;
  expiryDate: string;
  isRevoked: boolean;
  createdAtUtc: string;
  lastSeenAtUtc?: string;
}

export interface BlockUserRequest {
  blocked: boolean;
}

interface BackendAdminUser {
  id: string;
  userName: string;
  email: string;
  createdAtUtc: string;
  lastActiveAtUtc?: string | null;
  about: string | null;
  avatarUrl: string | null;
  checkInCount: number;
  addedShopsCount: number;
  roles: string[];
  isBlocked: boolean;
  activity?: unknown;
}

interface GetAdminUsersResponse {
  items: BackendAdminUser[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  activityPeriod?: AdminUserActivityWindow | null;
}

function parseUserActivity(value: unknown): AdminUserActivity | null {
  if (!value || typeof value !== 'object') return null;
  const fields = ['homeCheckIns', 'shopCheckIns', 'addedShops', 'addedRoasters', 'edits'] as const;
  const raw = value as Record<string, unknown>;
  if (!fields.every(key => typeof raw[key] === 'number' && Number.isSafeInteger(raw[key]) && raw[key] >= 0)) return null;
  return Object.fromEntries(fields.map(key => [key, raw[key]])) as unknown as AdminUserActivity;
}

function mapUserToAdmin(user: BackendAdminUser): AdminUser {
  return {
    id: user.id,
    userName: user.userName,
    email: user.email,
    roles: user.roles as UserRole[],
    about: user.about,
    createdAtUtc: user.createdAtUtc,
    lastActiveAtUtc: user.lastActiveAtUtc ?? null,
    avatarUrl: user.avatarUrl,
    checkInCount: user.checkInCount,
    addedShopsCount: user.addedShopsCount,
    isBlocked: user.isBlocked,
    activity: parseUserActivity(user.activity),
  };
}

function pickSessionString(row: Record<string, unknown>, ...keys: string[]): string | undefined {
  const byLower = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]));
  for (const key of keys) {
    const value = byLower.get(key.toLowerCase());
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

function pickSessionBool(row: Record<string, unknown>, ...keys: string[]): boolean {
  const byLower = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]));
  for (const key of keys) {
    const value = byLower.get(key.toLowerCase());
    if (typeof value === 'boolean') return value;
    if (value === 1 || value === 'true' || value === 'True') return true;
  }
  return false;
}

export function mapUserSession(raw: unknown): UserSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = pickSessionString(row, 'id', 'sessionId', 'refreshTokenId');
  if (!id) return null;

  return {
    id,
    deviceName: pickSessionString(row, 'deviceName', 'device', 'userAgent', 'clientName'),
    ipAddress: pickSessionString(row, 'ipAddress', 'ip', 'remoteIp'),
    expiryDate:
      pickSessionString(row, 'expiryDate', 'expiresAtUtc', 'expiryDateUtc', 'expiresAt') ?? '',
    isRevoked: pickSessionBool(row, 'isRevoked', 'revoked'),
    createdAtUtc:
      pickSessionString(row, 'createdAtUtc', 'createdAt', 'issuedAtUtc') ?? '',
    lastSeenAtUtc: pickSessionString(row, 'lastSeenAtUtc', 'lastUsedAtUtc', 'updatedAtUtc'),
  };
}

export async function getAdminUsers(
  params: {
    page?: number;
    pageSize?: number;
    search?: string;
    role?: UserRole;
    activity?: UserActivityFilter;
    period?: AdminUserActivityPeriod;
    sortBy?: AdminUserSortKey;
    sortDirection?: 'asc' | 'desc';
    date?: string;
  }
): Promise<ApiResponse<AdminUsersPage>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  const response = await httpClient.get<GetAdminUsersResponse>(
    API_ENDPOINTS.ADMIN.USERS,
    { params, cache: 'no-store' }
  );
  const raw = response.data as unknown as GetAdminUsersResponse;

  return {
    ...response,
    data: {
      ...toPaginatedResult((raw.items ?? []).map(mapUserToAdmin), response.meta, page, pageSize),
      totalCount: raw.totalItems ?? response.meta?.totalCount ?? (raw.items ?? []).length,
      totalPages: raw.totalPages ?? response.meta?.totalPages ?? 1,
      page: raw.currentPage ?? response.meta?.currentPage ?? page,
      pageSize: raw.pageSize ?? response.meta?.pageSize ?? pageSize,
      activityPeriod: raw.activityPeriod ?? null,
    },
  };
}

export async function updateUserRole(
  id: string,
  data: UpdateUserRoleRequest
): Promise<ApiResponse<string>> {
  return httpClient.patch<string>(API_ENDPOINTS.ADMIN.USER_ROLE(id), data);
}

export async function deleteAdminUser(id: string): Promise<ApiResponse<boolean>> {
  return httpClient.delete<boolean>(API_ENDPOINTS.ADMIN.USER_DELETE(id));
}

export async function blockUser(id: string, data: BlockUserRequest): Promise<ApiResponse<boolean>> {
  return httpClient.patch<boolean>(API_ENDPOINTS.ADMIN.USER_BLOCK(id), data);
}

export async function getUserStats(): Promise<ApiResponse<UserStats>> {
  return httpClient.get<UserStats>(API_ENDPOINTS.ADMIN.USER_STATS);
}

export async function getUserSessions(userId: string): Promise<ApiResponse<UserSession[]>> {
  const response = await httpClient.get<unknown>(API_ENDPOINTS.ADMIN.USER_SESSIONS(userId));
  return {
    ...response,
    data: unwrapAdminList<unknown>(response.data, 'sessions')
      .map(mapUserSession)
      .filter((session): session is UserSession => session !== null),
  };
}

export async function revokeUserSession(
  userId: string,
  sessionId: string
): Promise<ApiResponse<void>> {
  return httpClient.delete<void>(API_ENDPOINTS.ADMIN.USER_SESSION_BY_ID(userId, sessionId));
}

export async function revokeAllUserSessions(userId: string): Promise<ApiResponse<void>> {
  return httpClient.delete<void>(API_ENDPOINTS.ADMIN.USER_SESSIONS(userId));
}
