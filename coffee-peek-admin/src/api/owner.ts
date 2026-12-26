import { httpClient } from './core/httpClient';
import { API_ENDPOINTS } from './core/apiConfig';
import { ApiResponse } from './core/types';
import {
  AdminShopSchedule,
  AttachPublishedShopPhotosRequest,
  DeletePublishedShopPhotosRequest,
  mapPublishedShop,
  PublishedShop,
  PublishedShopContacts,
  PublishedShopLocation,
  toPublishedApiSchedules,
} from './admin';

export interface UpdateOwnerShopRequest {
  name?: string;
  priceRange?: 1 | 2 | 3;
  status?: 0 | 1;
  factualTagIds?: string[];
  factualTagScopeIds?: string[];
  description?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  siteLink?: string | null;
  instagramLink?: string | null;
  location?: PublishedShopLocation;
  schedules?: AdminShopSchedule[];
  catalogs?: {
    equipmentIds?: string[];
    beanIds?: string[];
    roasterIds?: string[];
    brewMethodIds?: string[];
  };
}

const mapOwnerShop = (raw: Record<string, unknown>) => ({
  ...mapPublishedShop(raw),
  profileRevision: typeof raw.profileRevision === 'number' ? raw.profileRevision : undefined,
});

export type OwnerShopProfile = ReturnType<typeof mapOwnerShop>;

export async function getOwnerShops(): Promise<ApiResponse<PublishedShop[]>> {
  const response = await httpClient.get<{ items: Record<string, unknown>[] }>(
    API_ENDPOINTS.OWNER.SHOPS
  );
  const raw = response.data as unknown as { items?: Record<string, unknown>[] };
  const items = raw.items ?? (Array.isArray(response.data) ? response.data : []);

  return {
    ...response,
    data: items.map((item) => mapPublishedShop(item)),
  };
}

export async function getOwnerShopById(id: string): Promise<ApiResponse<OwnerShopProfile>> {
  const response = await httpClient.get<Record<string, unknown>>(API_ENDPOINTS.OWNER.SHOP_BY_ID(id));
  return { ...response, data: mapOwnerShop(response.data ?? {}) };
}

export async function updateOwnerShop(
  id: string,
  data: UpdateOwnerShopRequest,
  expectedRevision?: number,
): Promise<ApiResponse<OwnerShopProfile>> {
  const body: Record<string, unknown> = {};
  if (data.name !== undefined) body.name = data.name;
  if (data.status !== undefined) body.status = data.status;
  if (data.priceRange !== undefined) body.priceRange = data.priceRange;
  if (data.factualTagIds !== undefined) {
    body.factualTagIds = data.factualTagIds;
    if (data.factualTagScopeIds !== undefined) body.factualTagScopeIds = data.factualTagScopeIds;
  }
  if (data.description !== undefined) body.description = data.description;
  if (data.phoneNumber !== undefined) body.phoneNumber = data.phoneNumber;
  if (data.email !== undefined) body.email = data.email;
  if (data.siteLink !== undefined) body.siteLink = data.siteLink;
  if (data.instagramLink !== undefined) body.instagramLink = data.instagramLink;
  if (data.location !== undefined) body.location = data.location;
  if (data.schedules !== undefined) body.schedules = toPublishedApiSchedules(data.schedules);
  if (data.catalogs !== undefined) body.catalogs = data.catalogs;

  const response = await httpClient.put<Record<string, unknown>>(
    API_ENDPOINTS.OWNER.SHOP_BY_ID(id),
    body,
    expectedRevision === undefined ? undefined : { headers: { 'If-Match': String(expectedRevision) } },
  );

  return { ...response, data: mapOwnerShop(response.data ?? {}) };
}

export async function reorderOwnerShopPhotos(
  id: string,
  photoIds: string[]
): Promise<ApiResponse<OwnerShopProfile>> {
  const response = await httpClient.put<Record<string, unknown>>(
    `${API_ENDPOINTS.OWNER.SHOP_BY_ID(id)}/photos/order`,
    { photoIds }
  );
  return { ...response, data: mapOwnerShop(response.data ?? {}) };
}

export async function attachOwnerShopPhotos(
  id: string,
  data: AttachPublishedShopPhotosRequest
): Promise<ApiResponse<OwnerShopProfile>> {
  const response = await httpClient.post<Record<string, unknown>>(
    API_ENDPOINTS.OWNER.SHOP_PHOTOS(id),
    data
  );
  return { ...response, data: mapOwnerShop(response.data ?? {}) };
}

export async function deleteOwnerShopPhotos(
  id: string,
  data: DeletePublishedShopPhotosRequest
): Promise<ApiResponse<OwnerShopProfile>> {
  const response = await httpClient.delete<Record<string, unknown>>(
    API_ENDPOINTS.OWNER.SHOP_PHOTOS(id),
    { data }
  );
  return { ...response, data: mapOwnerShop(response.data ?? {}) };
}

export type { PublishedShopContacts };
