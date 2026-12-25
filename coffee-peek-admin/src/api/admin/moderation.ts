import { httpClient } from '../core/httpClient';
import { API_ENDPOINTS } from '../core/apiConfig';
import type { ApiResponse, PaginatedResponse } from '../core/types';
import { parsePriceRange } from '../../constants/priceRange';
import { mapShopMenu, type ShopMenuDto } from '../menu';
import { apiDayOfWeekToUi } from '../../utils/dayOfWeek';
import { schedulesFromUtc } from '../../utils/shopForm';
import type { CheckInKindFields } from '../../utils/checkInKind';
import type { CommonShopListFilters, ModerationShopSortKey, ShopSortDirection } from '../shopListFilters';
import { parseCoffeeWave, type CoffeeWave } from '../../constants/coffeeWave';
import {
  formatTimeSpan,
  toPaginatedResult,
  type ListParams,
  type ModerationStatus,
  type PaginatedResult,
} from './shared';
import { toPublishedApiSchedules, type AdminShopSchedule } from './shops';

interface BackendShopContact {
  phoneNumber?: string | null;
  email?: string | null;
  siteLink?: string | null;
  instagramLink?: string | null;
}

interface BackendScheduleInterval {
  openTime: string;
  closeTime: string;
}

interface BackendSchedule {
  dayOfWeek: number | string;
  isClosed?: boolean;
  intervals?: BackendScheduleInterval[] | null;
}

interface BackendShopPhoto {
  fileName: string;
  storageKey: string;
  fullUrl: string;
}

interface BackendModerationShop {
  id: string;
  name: string;
  dataCompletenessScore: number;
  createdAtUtc?: string;
  address?: string | null;
  addressIsValidated?: boolean;
  description?: string | null;
  coffeeWave?: CoffeeWave | null;
  priceRange?: number | string;
  cityId?: string | null;
  userId: string;
  moderationStatus: ModerationStatus | number;
  publishedShopId?: string | null;
  shopContact?: BackendShopContact | null;
  schedules?: BackendSchedule[] | null;
  equipmentIds?: string[];
  coffeeBeanIds?: string[];
  roasterIds?: string[];
  brewMethodIds?: string[];
  shopPhotos?: BackendShopPhoto[] | null;
  menu?: unknown;
}

export type CheckInCurrentState = 'Pending' | 'Published' | 'Rejected' | 'Deleted';

export interface PhotoMetadataDto {
  id: string;
  fileName: string;
  contentType: string;
  storageKey: string;
  fullUrl: string | null;
  sizeBytes: number;
  ownerId: string;
  uploadedAt: string;
  sortIndex: number;
}

export interface ModerationCheckIn extends CheckInKindFields {
  id: string;
  checkInId: string;
  contentRevision: number;
  visitedAtUtc?: string | null;
  createdAt: string;
  text: string;
  rating?: { coffee: number; service: number; place: number } | null;
  userId: string;
  userName: string;
  shopId?: string | null;
  drinkSlug: string | null;
  customDrinkName: string | null;
  drinkNameRu: string | null;
  drinkNameEn: string | null;
  rejectedReason: string | null;
  moderatedBy: string | null;
  moderatedAt: string | null;
  moderationStatus: ModerationStatus;
  photos: PhotoMetadataDto[];
}

export interface CurrentModerationCheckIn extends ModerationCheckIn {
  currentState: CheckInCurrentState;
  hasCurrentSubmission: boolean;
  deletedAtUtc: string | null;
  deletedByModeratorId: string | null;
  deletionReason: string | null;
}

interface GetAllModerationShopsResponse {
  moderationShops: BackendModerationShop[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

interface ModerationCheckInsPage {
  items: CurrentModerationCheckIn[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface AdminCoffeeShop {
  id: string;
  name: string;
  dataCompletenessScore: number;
  address: string;
  cityId?: string;
  cityName?: string;
  userId?: string;
  addressIsValidated?: boolean;
  status: ModerationStatus;
  publishedShopId?: string;
  ownerEmail?: string;
  createdAtUtc: string;
  averageRating?: number;
  checkInCount?: number;
  description?: string;
  coffeeWave?: CoffeeWave | null;
  priceRange?: number;
  photos?: { fileName?: string; storageKey: string; fullUrl: string }[];
  shopContact?: {
    phone?: string;
    email?: string;
    website?: string;
    instagram?: string;
  };
  schedules?: AdminShopSchedule[];
  equipmentIds?: string[];
  coffeeBeanIds?: string[];
  roasterIds?: string[];
  brewMethodIds?: string[];
  equipments?: { id: string; name: string }[];
  beans?: { id: string; name: string }[];
  roasters?: { id: string; name: string }[];
  brewMethods?: { id: string; name: string }[];
  menu?: ShopMenuDto | null;
}

export interface UpdateCoffeeShopRequest {
  name?: string;
  address?: string;
  description?: string;
  coffeeWave?: CoffeeWave | null;
  priceRange?: number;
  cityId?: string;
  shopContact?: {
    phone?: string;
    email?: string;
    website?: string;
    instagram?: string;
  };
  schedules?: AdminShopSchedule[];
  equipmentIds?: string[];
  coffeeBeanIds?: string[];
  roasterIds?: string[];
  brewMethodIds?: string[];
}

export interface ModerationActionRequest {
  comment?: string;
}

export type ShopIssueCategory =
  | 'OutdatedMenu'
  | 'ShopClosed'
  | 'IncorrectAddress'
  | 'WrongOpeningHours'
  | 'IncorrectPhotos'
  | 'Other';

export type ShopIssueReportStatus = 'Submitted' | 'Reviewed' | 'Fixed' | 'Invalid';

export interface AdminShopIssueReport {
  id: string;
  shopId: string;
  reportedByUserId: string;
  category: ShopIssueCategory;
  description: string | null;
  status: ShopIssueReportStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAtUtc: string;
}

interface ShopReportListParams {
  status?: ShopIssueReportStatus;
  shopId?: string;
  page?: number;
  pageSize?: number;
}

function mapModerationStatus(status: ModerationStatus | number | undefined): ModerationStatus {
  if (status === undefined || status === null) return 'Pending';
  if (typeof status === 'string') return status;
  return (['Pending', 'Approved', 'Rejected'][status] ?? 'Pending') as ModerationStatus;
}

function mapBackendSchedules(schedules?: BackendSchedule[] | null): AdminShopSchedule[] {
  if (!schedules?.length) return [];

  return schedulesFromUtc(
    schedules.map((schedule) => ({
      dayOfWeek: apiDayOfWeekToUi(schedule.dayOfWeek),
      isClosed: Boolean(schedule.isClosed),
      intervals: (schedule.intervals ?? []).map((interval) => ({
        openTime: formatTimeSpan(interval.openTime),
        closeTime: formatTimeSpan(interval.closeTime),
      })),
    }))
  );
}

function mapShopToAdmin(shop: BackendModerationShop): AdminCoffeeShop {
  return {
    id: shop.id,
    name: shop.name,
    dataCompletenessScore: shop.dataCompletenessScore,
    address: shop.address ?? '',
    cityId: shop.cityId ?? undefined,
    userId: shop.userId,
    addressIsValidated: shop.addressIsValidated,
    status: mapModerationStatus(shop.moderationStatus),
    publishedShopId: shop.publishedShopId ?? undefined,
    description: shop.description ?? undefined,
    coffeeWave: parseCoffeeWave(shop.coffeeWave),
    priceRange: parsePriceRange(shop.priceRange),
    photos: shop.shopPhotos?.map((photo) => ({
      fileName: photo.fileName,
      storageKey: photo.storageKey,
      fullUrl: photo.fullUrl,
    })),
    shopContact: shop.shopContact
      ? {
          phone: shop.shopContact.phoneNumber ?? undefined,
          email: shop.shopContact.email ?? undefined,
          website: shop.shopContact.siteLink ?? undefined,
          instagram: shop.shopContact.instagramLink ?? undefined,
        }
      : undefined,
    schedules: mapBackendSchedules(shop.schedules),
    equipmentIds: shop.equipmentIds ?? [],
    coffeeBeanIds: shop.coffeeBeanIds ?? [],
    roasterIds: shop.roasterIds ?? [],
    brewMethodIds: shop.brewMethodIds ?? [],
    createdAtUtc: shop.createdAtUtc ?? '',
    menu: mapShopMenu(shop.menu),
  };
}

function buildModerationShopBody(shop: BackendModerationShop, updates: UpdateCoffeeShopRequest) {
  const contact = updates.shopContact;
  return {
    ...shop,
    menu: null,
    name: updates.name ?? shop.name,
    address: updates.address ?? shop.address,
    description: updates.description ?? shop.description,
    coffeeWave: updates.coffeeWave !== undefined ? updates.coffeeWave : shop.coffeeWave,
    priceRange: updates.priceRange ?? shop.priceRange,
    cityId: updates.cityId || shop.cityId || null,
    shopContact: contact
      ? {
          phoneNumber: contact.phone || null,
          email: contact.email || null,
          siteLink: contact.website || null,
          instagramLink: contact.instagram || null,
        }
      : shop.shopContact,
    schedules: updates.schedules ? toPublishedApiSchedules(updates.schedules) : shop.schedules ?? [],
    equipmentIds: updates.equipmentIds ?? shop.equipmentIds ?? [],
    coffeeBeanIds: updates.coffeeBeanIds ?? shop.coffeeBeanIds ?? [],
    roasterIds: updates.roasterIds ?? shop.roasterIds ?? [],
    brewMethodIds: updates.brewMethodIds ?? shop.brewMethodIds ?? [],
    shopPhotos: shop.shopPhotos ?? [],
  };
}

function buildStatusParams(id: string, status: ModerationStatus, comment?: string) {
  return {
    id,
    status,
    ...(comment?.trim() ? { comment: comment.trim() } : {}),
  };
}

export async function getModerationShops(
  params: ListParams & CommonShopListFilters & { sortBy?: ModerationShopSortKey; sortDirection?: ShopSortDirection } = {},
  signal?: AbortSignal,
): Promise<ApiResponse<PaginatedResult<AdminCoffeeShop>>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  const response = await httpClient.get<GetAllModerationShopsResponse>(
    API_ENDPOINTS.MODERATION.SHOPS,
    { params, signal, cache: 'no-store' }
  );
  const raw = response.data as unknown as GetAllModerationShopsResponse;

  return {
    ...response,
    data: toPaginatedResult(
      (raw.moderationShops ?? []).map(mapShopToAdmin),
      response.meta ?? { totalCount: raw.totalItems, totalPages: raw.totalPages, currentPage: raw.currentPage, pageSize: raw.pageSize },
      page,
      pageSize
    ),
  };
}

export async function getModerationShopById(id: string): Promise<ApiResponse<AdminCoffeeShop>> {
  const response = await httpClient.get<BackendModerationShop>(
    API_ENDPOINTS.MODERATION.SHOP_BY_ID(id)
  );

  return {
    ...response,
    data: mapShopToAdmin(response.data),
  };
}

export async function approveShop(id: string, data?: ModerationActionRequest): Promise<ApiResponse<void>> {
  return httpClient.put<void>(API_ENDPOINTS.MODERATION.SHOP_STATUS, undefined, {
    params: buildStatusParams(id, 'Approved', data?.comment),
  });
}

export async function rejectShop(id: string, data?: ModerationActionRequest): Promise<ApiResponse<void>> {
  return httpClient.put<void>(API_ENDPOINTS.MODERATION.SHOP_STATUS, undefined, {
    params: buildStatusParams(id, 'Rejected', data?.comment),
  });
}

export async function updateCoffeeShop(
  id: string,
  data: UpdateCoffeeShopRequest
): Promise<ApiResponse<AdminCoffeeShop>> {
  const shopResponse = await httpClient.get<BackendModerationShop>(
    API_ENDPOINTS.MODERATION.SHOP_BY_ID(id)
  );
  const shop = shopResponse.data;
  const response = await httpClient.put<BackendModerationShop>(
    API_ENDPOINTS.MODERATION.SHOPS,
    buildModerationShopBody(shop, data)
  );

  return {
    ...response,
    data: mapShopToAdmin(response.data ?? shop),
  };
}

export async function getModerationCheckIns(
  params: Omit<ListParams, 'status'> & { currentState?: CheckInCurrentState; userId?: string } = {},
  signal?: AbortSignal,
): Promise<ApiResponse<PaginatedResult<CurrentModerationCheckIn>>> {
  const response = await httpClient.get<ModerationCheckInsPage>(`${API_ENDPOINTS.MODERATION.CHECK_INS}/current`, { params, signal, cache: 'no-store' });
  const raw = response.data;
  return {
    ...response,
    data: {
      items: raw.items,
      totalCount: response.meta?.totalCount ?? raw.totalItems,
      totalPages: response.meta?.totalPages ?? raw.totalPages,
      page: response.meta?.currentPage ?? raw.currentPage,
      pageSize: response.meta?.pageSize ?? raw.pageSize,
    },
  };
}

export async function removeCheckIn(checkInId: string, expectedRevision: number, reason: string): Promise<ApiResponse<null>> {
  return httpClient.put<null>(`/api/admin/check-ins/${encodeURIComponent(checkInId)}/removal`, {
    expectedRevision, reason: reason.trim(),
  });
}

export async function getModerationCheckIn(id: string): Promise<ApiResponse<ModerationCheckIn>> {
  return httpClient.get<ModerationCheckIn>(`${API_ENDPOINTS.MODERATION.CHECK_INS}/${encodeURIComponent(id)}`);
}

export async function approveCheckIn(submissionId: string, data?: ModerationActionRequest): Promise<ApiResponse<ModerationStatus>> {
  return httpClient.put<ModerationStatus>(API_ENDPOINTS.MODERATION.CHECK_INS, {
    submissionId, moderationStatus: 'Approved', comment: data?.comment?.trim() || null, rejectReason: null,
  });
}

export async function rejectCheckIn(submissionId: string, data?: ModerationActionRequest): Promise<ApiResponse<ModerationStatus>> {
  const reason = data?.comment?.trim() || '';
  if (reason.length < 2 || reason.length > 1000) throw new Error('Причина отклонения должна содержать от 2 до 1000 символов');
  return httpClient.put<ModerationStatus>(API_ENDPOINTS.MODERATION.CHECK_INS, {
    submissionId, moderationStatus: 'Rejected', comment: null, rejectReason: reason,
  });
}

export async function getShopIssueReports(
  params: ShopReportListParams = {},
  signal?: AbortSignal,
): Promise<ApiResponse<PaginatedResponse<AdminShopIssueReport>>> {
  return httpClient.get<PaginatedResponse<AdminShopIssueReport>>(API_ENDPOINTS.ADMIN.SHOP_REPORTS, { params, signal, cache: 'no-store' });
}

export async function updateShopIssueReportStatus(
  id: string,
  status: Exclude<ShopIssueReportStatus, 'Submitted'>
): Promise<ApiResponse<ShopIssueReportStatus>> {
  return httpClient.put<ShopIssueReportStatus>(API_ENDPOINTS.ADMIN.SHOP_REPORT_STATUS(id), { status });
}
