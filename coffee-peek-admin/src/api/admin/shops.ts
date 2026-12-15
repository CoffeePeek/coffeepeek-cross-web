import { httpClient } from '../core/httpClient';
import { API_ENDPOINTS } from '../core/apiConfig';
import type { ApiResponse } from '../core/types';
import type { PriceRangeLevel } from '../../constants/priceRange';
import { parsePriceRange, toPriceRangeLevel } from '../../constants/priceRange';
import type { CoffeeFocus } from '../../constants/shopCatalog';
import { COFFEE_FOCUS_TO_API, parseCoffeeFocus } from '../../constants/shopCatalog';
import { apiDayOfWeekToUi, uiDayToDotNetName } from '../../utils/dayOfWeek';
import { schedulesFromUtc, schedulesToUtc } from '../../utils/shopForm';
import type { PublishedShopListFilters, PublishedShopSortKey, ShopSortDirection } from '../shopListFilters';
import { parseCoffeeWave, type CoffeeWave } from '../../constants/coffeeWave';
import {
  asRecord,
  formatTimeSpan,
  mapEnumStatus,
  pickNumber,
  pickString,
  toBackendTime,
  toPaginatedResult,
  unwrapAdminList,
  type PaginatedResult,
} from './shared';

export type CoffeeShopStatus = 'Active' | 'TemporarilyClosed' | 'PermanentlyClosed';
export type { PriceRangeLevel } from '../../constants/priceRange';

export interface AdminShopSchedule {
  dayOfWeek: number;
  isClosed?: boolean;
  openTime: string;
  closeTime: string;
  utcDayOfWeek?: number;
  openTimeUtc?: string;
  closeTimeUtc?: string;
}

export interface PublishedShopLocation {
  cityId?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface PublishedShopContacts {
  phoneNumber?: string | null;
  email?: string | null;
  siteLink?: string | null;
  instagramLink?: string | null;
}

export interface ShopTagDto {
  id: string;
  slug: string;
  name: string;
  description?: string;
  sortOrder: number;
}

export interface AdminShopTag {
  id: string;
  slug: string;
  name: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface CreateShopTagRequest {
  slug: string;
  name: string;
  description?: string;
  sortOrder: number;
}

export interface UpdateShopTagRequest {
  name: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface PublishedShopPhoto {
  id: string;
  fileName: string;
  contentType: string;
  storageKey: string;
  fullUrl: string;
  sizeBytes: number;
  sortIndex: number;
}

export interface PublishedShop {
  id: string;
  publicSlug?: string;
  name: string;
  dataCompletenessScore: number;
  cityId: string;
  status: CoffeeShopStatus;
  creatorId: string;
  ownerUserId: string | null;
  moderationId: string | null;
  createdAtUtc: string;
  isHidden: boolean;
  isNew: boolean;
  priceRange?: 1 | 2 | 3 | 4;
  description?: string;
  coffeeFocus?: CoffeeFocus;
  coffeeWave?: CoffeeWave | null;
  tagSlugs?: string[];
  tagIds?: string[];
  photos: PublishedShopPhoto[];
  tags?: ShopTagDto[];
  location?: PublishedShopLocation;
  contacts?: PublishedShopContacts;
  schedules?: AdminShopSchedule[];
  equipmentIds?: string[];
  beanIds?: string[];
  roasterIds?: string[];
  brewMethodIds?: string[];
}

export interface UpdatePublishedShopRequest {
  name?: string;
  description?: string | null;
  coffeeWave?: CoffeeWave | null;
  priceRange?: PriceRangeLevel | number;
  status?: CoffeeShopStatus;
  isNew?: boolean;
  location?: PublishedShopLocation;
  contacts?: PublishedShopContacts;
  schedules?: AdminShopSchedule[];
  catalogs?: {
    equipmentIds?: string[];
    beanIds?: string[];
    roasterIds?: string[];
    brewMethodIds?: string[];
  };
}

export interface AttachPublishedShopPhotosRequest {
  photos: Array<{
    fileName: string;
    contentType: string;
    storageKey: string;
    size: number;
  }>;
}

export interface DeletePublishedShopPhotosRequest {
  photoIds: string[];
}

interface GetAdminCoffeeShopsResponse {
  items: Record<string, unknown>[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

function pickHiddenFlag(shop: Record<string, unknown>): boolean {
  for (const key of ['isHidden', 'hidden', 'IsHidden', 'Hidden']) {
    if (!(key in shop)) continue;
    const value = shop[key];
    if (value === true || value === 1 || value === 'true' || value === 'True') return true;
    if (value === false || value === 0 || value === 'false' || value === 'False') return false;
  }
  for (const key of ['isVisible', 'visible', 'IsVisible', 'Visible']) {
    if (!(key in shop)) continue;
    const value = shop[key];
    if (value === true || value === 1 || value === 'true' || value === 'True') return false;
    if (value === false || value === 0 || value === 'false' || value === 'False') return true;
  }
  return false;
}

function mapPublishedSchedules(raw: unknown): AdminShopSchedule[] {
  if (!Array.isArray(raw)) return [];
  return schedulesFromUtc(
    (raw as Record<string, unknown>[]).map((schedule) => {
      const intervals = (schedule.intervals ?? schedule.Intervals) as
        | Array<Record<string, unknown>>
        | undefined;
      const interval = Array.isArray(intervals) ? intervals[0] : undefined;
      return {
        dayOfWeek: apiDayOfWeekToUi(
          (schedule.dayOfWeek ?? schedule.DayOfWeek) as number | string | undefined
        ),
        isClosed: Boolean(schedule.isClosed ?? schedule.IsClosed),
        openTime: formatTimeSpan(
          String(interval?.openTime ?? interval?.OpenTime ?? schedule.openTime ?? schedule.OpenTime ?? '')
        ),
        closeTime: formatTimeSpan(
          String(interval?.closeTime ?? interval?.CloseTime ?? schedule.closeTime ?? schedule.CloseTime ?? '')
        ),
      };
    })
  );
}

/** Local week → JSON schedule DTOs (UTC, no duplicate days). Shared with the owner API. */
export function toPublishedApiSchedules(schedules: AdminShopSchedule[]) {
  return schedulesToUtc(schedules).map((schedule) =>
    schedule.isClosed || !schedule.openTime || !schedule.closeTime
      ? { dayOfWeek: uiDayToDotNetName(schedule.dayOfWeek), isClosed: true, intervals: [] }
      : {
          dayOfWeek: uiDayToDotNetName(schedule.dayOfWeek),
          isClosed: false,
          intervals: [
            {
              openTime: toBackendTime(schedule.openTime),
              closeTime: toBackendTime(schedule.closeTime),
            },
          ],
        }
  );
}

export function mapPublishedShop(shop: Record<string, unknown>): PublishedShop {
  const photos = Array.isArray(shop.photos)
    ? (shop.photos as Record<string, unknown>[])
    : Array.isArray(shop.Photos)
      ? (shop.Photos as Record<string, unknown>[])
      : [];
  const tags = Array.isArray(shop.tags)
    ? (shop.tags as Record<string, unknown>[])
    : Array.isArray(shop.Tags)
      ? (shop.Tags as Record<string, unknown>[])
      : undefined;

  const locationRaw = asRecord(shop.location ?? shop.Location);
  const contactsRaw = asRecord(shop.contacts ?? shop.Contacts ?? shop.shopContact ?? shop.ShopContact);
  const catalogsRaw = asRecord(shop.catalogs ?? shop.Catalogs);

  const location: PublishedShopLocation | undefined = locationRaw
    ? {
        cityId: pickString(locationRaw.cityId, locationRaw.CityId),
        address: pickString(locationRaw.address, locationRaw.Address),
        latitude: pickNumber(locationRaw.latitude, locationRaw.Latitude) ?? null,
        longitude: pickNumber(locationRaw.longitude, locationRaw.Longitude) ?? null,
      }
    : pickString(shop.address, shop.Address) || pickString(shop.cityId, shop.CityId)
      ? {
          cityId: pickString(shop.cityId, shop.CityId),
          address: pickString(shop.address, shop.Address),
          latitude: pickNumber(shop.latitude, shop.Latitude) ?? null,
          longitude: pickNumber(shop.longitude, shop.Longitude) ?? null,
        }
      : undefined;

  const contacts: PublishedShopContacts | undefined = contactsRaw
    ? {
        phoneNumber: pickString(
          contactsRaw.phoneNumber,
          contactsRaw.PhoneNumber,
          contactsRaw.phone,
          contactsRaw.Phone
        ) ?? null,
        email: pickString(contactsRaw.email, contactsRaw.Email) ?? null,
        siteLink: pickString(
          contactsRaw.siteLink,
          contactsRaw.SiteLink,
          contactsRaw.website,
          contactsRaw.Website
        ) ?? null,
        instagramLink: pickString(
          contactsRaw.instagramLink,
          contactsRaw.InstagramLink,
          contactsRaw.instagram,
          contactsRaw.Instagram
        ) ?? null,
      }
    : undefined;

  const equipmentIds =
    (Array.isArray(shop.equipmentIds) ? (shop.equipmentIds as unknown[]).map(String) : undefined) ??
    (Array.isArray(catalogsRaw?.equipmentIds)
      ? (catalogsRaw!.equipmentIds as unknown[]).map(String)
      : undefined) ??
    (Array.isArray(catalogsRaw?.EquipmentIds)
      ? (catalogsRaw!.EquipmentIds as unknown[]).map(String)
      : undefined);

  const beanIds =
    (Array.isArray(shop.beanIds) ? (shop.beanIds as unknown[]).map(String) : undefined) ??
    (Array.isArray(shop.coffeeBeanIds) ? (shop.coffeeBeanIds as unknown[]).map(String) : undefined) ??
    (Array.isArray(catalogsRaw?.beanIds) ? (catalogsRaw!.beanIds as unknown[]).map(String) : undefined) ??
    (Array.isArray(catalogsRaw?.BeanIds) ? (catalogsRaw!.BeanIds as unknown[]).map(String) : undefined);

  const roasterIds =
    (Array.isArray(shop.roasterIds) ? (shop.roasterIds as unknown[]).map(String) : undefined) ??
    (Array.isArray(catalogsRaw?.roasterIds)
      ? (catalogsRaw!.roasterIds as unknown[]).map(String)
      : undefined) ??
    (Array.isArray(catalogsRaw?.RoasterIds)
      ? (catalogsRaw!.RoasterIds as unknown[]).map(String)
      : undefined);

  const brewMethodIds =
    (Array.isArray(shop.brewMethodIds) ? (shop.brewMethodIds as unknown[]).map(String) : undefined) ??
    (Array.isArray(catalogsRaw?.brewMethodIds)
      ? (catalogsRaw!.brewMethodIds as unknown[]).map(String)
      : undefined) ??
    (Array.isArray(catalogsRaw?.BrewMethodIds)
      ? (catalogsRaw!.BrewMethodIds as unknown[]).map(String)
      : undefined);

  const cityId =
    pickString(location?.cityId, shop.cityId, shop.CityId) ?? '';

  return {
    id: String(shop.id ?? shop.Id ?? ''),
    name: String(shop.name ?? shop.Name ?? ''),
    dataCompletenessScore: pickNumber(
      shop.dataCompletenessScore,
      shop.DataCompletenessScore
    ) ?? 0,
    cityId,
    status: mapEnumStatus<CoffeeShopStatus>(
      (shop.status ?? shop.Status) as CoffeeShopStatus | number,
      ['Active', 'TemporarilyClosed', 'PermanentlyClosed']
    ),
    creatorId: String(shop.creatorId ?? shop.CreatorId ?? ''),
    publicSlug: pickString(shop.publicSlug, shop.PublicSlug),
    ownerUserId: shop.ownerUserId || shop.OwnerUserId ? String(shop.ownerUserId ?? shop.OwnerUserId) : null,
    moderationId:
      shop.moderationId || shop.ModerationId ? String(shop.moderationId ?? shop.ModerationId) : null,
    createdAtUtc: String(shop.createdAtUtc ?? shop.CreatedAtUtc ?? ''),
    isHidden: pickHiddenFlag(shop),
    isNew: (shop.isNew ?? shop.IsNew) === true,
    priceRange: parsePriceRange(shop.priceRange ?? shop.PriceRange),
    description: pickString(shop.description, shop.Description),
    coffeeFocus: parseCoffeeFocus(shop.coffeeFocus ?? shop.CoffeeFocus ?? shop.type ?? shop.Type),
    coffeeWave: parseCoffeeWave(shop.coffeeWave ?? shop.CoffeeWave),
    tagSlugs: Array.isArray(shop.tagSlugs)
      ? (shop.tagSlugs as unknown[]).map(String)
      : Array.isArray(shop.TagSlugs)
        ? (shop.TagSlugs as unknown[]).map(String)
        : undefined,
    tagIds: Array.isArray(shop.tagIds)
      ? (shop.tagIds as unknown[]).map(String)
      : Array.isArray(shop.TagIds)
        ? (shop.TagIds as unknown[]).map(String)
        : undefined,
    location,
    contacts,
    schedules: mapPublishedSchedules(shop.schedules ?? shop.Schedules),
    equipmentIds,
    beanIds,
    roasterIds,
    brewMethodIds,
    photos: photos
      .map((photo) => ({
        id: String(photo.id ?? photo.Id ?? ''),
        fileName: String(photo.fileName ?? photo.FileName ?? ''),
        contentType: String(photo.contentType ?? photo.ContentType ?? ''),
        storageKey: String(photo.storageKey ?? photo.StorageKey ?? ''),
        fullUrl: String(photo.fullUrl ?? photo.FullUrl ?? ''),
        sizeBytes: Number(photo.sizeBytes ?? photo.SizeBytes ?? photo.size ?? photo.Size ?? 0),
        sortIndex: Number(photo.sortIndex ?? photo.SortIndex ?? 0),
      }))
      .sort((left, right) => left.sortIndex - right.sortIndex),
    tags: tags?.map((tag) => ({
      id: String(tag.id ?? tag.Id ?? ''),
      slug: String(tag.slug ?? tag.Slug ?? ''),
      name: String(tag.name ?? tag.Name ?? ''),
      description: pickString(tag.description, tag.Description),
      sortOrder: Number(tag.sortOrder ?? tag.SortOrder ?? 0),
    })),
  };
}

export async function getPublishedShops(
  params: PublishedShopListFilters & {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: CoffeeShopStatus;
    sortBy?: PublishedShopSortKey;
    sortDirection?: ShopSortDirection;
  } = {},
  signal?: AbortSignal,
): Promise<ApiResponse<PaginatedResult<PublishedShop>>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  const response = await httpClient.get<GetAdminCoffeeShopsResponse>(
    API_ENDPOINTS.ADMIN.SHOPS,
    {
      signal,
      cache: 'no-store',
      params: {
        ...params,
        page,
        pageSize,
        search: params.search,
        status: params.status,
        sortBy: params.sortBy,
        sortDirection: params.sortDirection,
      },
    }
  );
  const raw = response.data as unknown as GetAdminCoffeeShopsResponse & {
    coffeeShops?: Record<string, unknown>[];
    shops?: Record<string, unknown>[];
  };
  const list = raw.items ?? raw.coffeeShops ?? raw.shops ?? [];

  return {
    ...response,
    data: toPaginatedResult(
      list.map((item) => mapPublishedShop(item)),
      response.meta ?? { totalCount: raw.totalItems, totalPages: raw.totalPages, currentPage: raw.currentPage, pageSize: raw.pageSize },
      page,
      pageSize
    ),
  };
}

export async function getPublishedShopById(id: string): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.get<Record<string, unknown>>(API_ENDPOINTS.ADMIN.SHOP_BY_ID(id));
  const raw = response.data ?? {};
  const nested = ['shop', 'Shop', 'coffeeShop', 'CoffeeShop']
    .map((key) => raw[key])
    .find((value) => value && typeof value === 'object' && !Array.isArray(value));
  return {
    ...response,
    data: mapPublishedShop((nested as Record<string, unknown> | undefined) ?? raw),
  };
}

export async function reorderPublishedShopPhotos(
  id: string,
  photoIds: string[]
): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.put<Record<string, unknown>>(
    `${API_ENDPOINTS.ADMIN.SHOP_BY_ID(id)}/photos/order`,
    { photoIds }
  );
  return { ...response, data: mapPublishedShop(response.data) };
}

function normalizePriceRange(value: PriceRangeLevel | number): PriceRangeLevel {
  return toPriceRangeLevel(value);
}

function publishedShopBody(data: UpdatePublishedShopRequest) {
  const body: Record<string, unknown> = {};
  if (data.name !== undefined) body.name = data.name;
  if (data.description !== undefined) body.description = data.description;
  if (data.coffeeWave !== undefined) body.coffeeWave = data.coffeeWave;
  if (data.priceRange !== undefined) body.priceRange = normalizePriceRange(data.priceRange);
  if (data.status !== undefined) body.status = data.status;
  if (data.isNew !== undefined) body.isNew = data.isNew;
  if (data.location !== undefined) body.location = data.location;
  if (data.contacts !== undefined) body.contacts = data.contacts;
  if (data.schedules !== undefined) body.schedules = toPublishedApiSchedules(data.schedules);
  if (data.catalogs !== undefined) body.catalogs = data.catalogs;

  return body;
}

export type CreatePublishedShopRequest = Omit<UpdatePublishedShopRequest, 'location'> & {
  name: string;
  priceRange: PriceRangeLevel | number;
  location: { cityId: string; address: string; latitude: number; longitude: number };
  focus: CoffeeFocus;
  tagIds: string[];
  isHidden: boolean;
};

export async function createPublishedShop(data: CreatePublishedShopRequest): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.post<Record<string, unknown>>(API_ENDPOINTS.ADMIN.SHOPS, {
    ...publishedShopBody(data),
    type: COFFEE_FOCUS_TO_API[data.focus],
    tagIds: data.tagIds,
    isHidden: data.isHidden,
  });
  const shop = mapPublishedShop(response.data ?? {});
  if (!shop.id) throw new Error('Сервер не вернул ID. Проверьте список кофеен перед повторным созданием.');
  return { ...response, data: shop };
}

export async function updatePublishedShop(
  id: string,
  data: UpdatePublishedShopRequest
): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.put<Record<string, unknown>>(
    API_ENDPOINTS.ADMIN.SHOP_BY_ID(id),
    publishedShopBody(data)
  );

  return { ...response, data: mapPublishedShop(response.data ?? {}) };
}

export async function attachPublishedShopPhotos(
  id: string,
  data: AttachPublishedShopPhotosRequest
): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.post<Record<string, unknown>>(
    API_ENDPOINTS.ADMIN.SHOP_PHOTOS(id),
    data
  );
  return { ...response, data: mapPublishedShop(response.data ?? {}) };
}

export async function deletePublishedShopPhotos(
  id: string,
  data: DeletePublishedShopPhotosRequest
): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.delete<Record<string, unknown>>(
    API_ENDPOINTS.ADMIN.SHOP_PHOTOS(id),
    { data }
  );
  return { ...response, data: mapPublishedShop(response.data ?? {}) };
}

export async function patchPublishedShopFocus(
  id: string,
  coffeeFocus: CoffeeFocus
): Promise<ApiResponse<PublishedShop>> {
  const focusValue = COFFEE_FOCUS_TO_API[coffeeFocus];
  const response = await httpClient.patch<Record<string, unknown>>(
    API_ENDPOINTS.ADMIN.SHOP_FOCUS(id),
    { coffeeFocus: focusValue, type: focusValue }
  );
  return { ...response, data: mapPublishedShop(response.data) };
}

export async function setPublishedShopVisibility(
  id: string,
  hidden: boolean
): Promise<ApiResponse<PublishedShop | undefined>> {
  const response = await httpClient.patch<Record<string, unknown>>(
    API_ENDPOINTS.ADMIN.SHOP_VISIBILITY(id),
    { hidden }
  );
  if (response.isSuccess === false) {
    throw new Error(response.message || 'Не удалось изменить видимость');
  }
  const raw = response.data;
  const looksLikeShop = raw && typeof raw === 'object' && (raw.id || raw.Id);
  const mapped = looksLikeShop ? mapPublishedShop(raw) : undefined;
  if (mapped) mapped.isHidden = hidden;

  return {
    ...response,
    data: mapped,
  };
}

export async function assignPublishedShopOwner(
  id: string,
  ownerUserId: string | null
): Promise<ApiResponse<PublishedShop>> {
  const response = await httpClient.patch<Record<string, unknown>>(
    API_ENDPOINTS.ADMIN.SHOP_OWNER(id),
    { ownerUserId }
  );

  return { ...response, data: mapPublishedShop(response.data) };
}

export async function getAdminShopTags(): Promise<ApiResponse<AdminShopTag[]>> {
  const response = await httpClient.get<unknown>(API_ENDPOINTS.ADMIN.SHOP_TAGS);
  return {
    ...response,
    data: unwrapAdminList<AdminShopTag>(response.data, 'tags'),
  };
}

export async function createAdminShopTag(
  body: CreateShopTagRequest
): Promise<ApiResponse<AdminShopTag>> {
  return httpClient.post<AdminShopTag>(API_ENDPOINTS.ADMIN.SHOP_TAGS, body);
}

export async function updateAdminShopTag(
  id: string,
  body: UpdateShopTagRequest
): Promise<ApiResponse<AdminShopTag>> {
  return httpClient.patch<AdminShopTag>(API_ENDPOINTS.ADMIN.SHOP_TAG_BY_ID(id), body);
}

export async function deactivateAdminShopTag(id: string): Promise<ApiResponse<void>> {
  return httpClient.delete<void>(API_ENDPOINTS.ADMIN.SHOP_TAG_BY_ID(id));
}

export async function assignShopTags(
  shopId: string,
  tagIds: string[]
): Promise<ApiResponse<void>> {
  return httpClient.put<void>(API_ENDPOINTS.ADMIN.SHOP_TAGS_ASSIGN(shopId), {
    tagIds: tagIds.slice(0, 20),
  });
}
