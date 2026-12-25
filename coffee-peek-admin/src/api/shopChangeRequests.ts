import { httpClient } from './core/httpClient';
import type { OwnerEditorialChange } from './ownerCatalogMenu';
import { API_ENDPOINTS } from './core/apiConfig';

export type ShopChangeSection =
  | 'Photos' | 'Contacts' | 'Description' | 'Tags'
  | 'Roasters' | 'Equipment' | 'Menu' | 'BrewMethods' | 'CoffeeShelf' | 'OwnerEditorial';
export type ShopChangeStatus = 'Pending' | 'Approved' | 'Rejected';
export type MenuItemAvailability = 'Unknown' | 'Present' | 'Absent';

export interface UploadedPhotoDto {
  fileName: string;
  contentType: string;
  storageKey: string;
  size: number;
  fullUrl?: string | null;
}

export interface ShopChangePayloadDto {
  ownerEditorial?: OwnerEditorialChange | null;
  description?: string | null;
  contacts?: {
    phoneNumber: string | null;
    email: string | null;
    siteLink: string | null;
    instagramLink: string | null;
  } | null;
  photos?: { retainedPhotoIds: string[]; newPhotos: UploadedPhotoDto[] } | null;
  tagIds?: string[] | null;
  roasterIds?: string[] | null;
  equipmentIds?: string[] | null;
  menu?: {
    items: Array<{
      slug: string;
      availability: MenuItemAvailability;
      price: number | null;
      volumeMl: number | null;
    }>;
    retainedPhotoIds: string[];
    newPhotos: UploadedPhotoDto[];
  } | null;
  brewMethodIds?: string[] | null;
  coffeeShelf?: {
    shelfVersion: string;
    items: Array<{ coffeeSlug: string; weightGrams: number; isAvailable: boolean }>;
  } | null;
}

export interface ShopChangeRequestDto {
  id: string;
  shopId: string;
  shopSlug?: string | null;
  submittedByUserId: string;
  section: ShopChangeSection;
  payload: ShopChangePayloadDto;
  status: ShopChangeStatus;
  isApplying?: boolean;
  menuReviewToken?: string | null;
  menuCorrections?: Array<{ slug: string; originalPrice: number | null; price: number }> | null;
  reviewedByUserId: string | null;
  reviewedAtUtc: string | null;
  rejectionReason: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface ShopChangeRequestPageDto {
  items: ShopChangeRequestDto[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface ShopChangeRequestQuery {
  includeShopSlug?: boolean;
  page?: number;
  pageSize?: number;
  status?: ShopChangeStatus;
  shopId?: string;
  section?: ShopChangeSection;
  submittedByUserId?: string;
}

export function getShopChangeRequests(query: ShopChangeRequestQuery = {}, signal?: AbortSignal) {
  return httpClient.get<ShopChangeRequestPageDto>(API_ENDPOINTS.SHOP_CHANGE_REQUESTS.BASE, { params: query, signal, cache: 'no-store' });
}

export function getShopChangeRequest(id: string, signal?: AbortSignal, includeShopSlug = false) {
  return httpClient.get<ShopChangeRequestDto>(API_ENDPOINTS.SHOP_CHANGE_REQUESTS.BY_ID(id), { cache: 'no-store', signal, ...(includeShopSlug ? { params: { includeShopSlug } } : {}) });
}

export function updateShopChangeRequest(
  id: string,
  body: { section: Exclude<ShopChangeSection, 'CoffeeShelf' | 'OwnerEditorial'>; payload: ShopChangePayloadDto }
) {
  return httpClient.put<ShopChangeRequestDto>(API_ENDPOINTS.SHOP_CHANGE_REQUESTS.BY_ID(id), body);
}

export function approveCorrectedMenu(
  id: string, menuReviewToken: string, prices: Array<{ slug: string; price: number }>,
) {
  return httpClient.put<unknown>(API_ENDPOINTS.SHOP_CHANGE_REQUESTS.APPROVE_MENU(id), { menuReviewToken, prices });
}

export function reviewShopChangeRequest(
  id: string,
  status: Exclude<ShopChangeStatus, 'Pending'>,
  comment: string | null,
  signal?: AbortSignal,
) {
  return httpClient.put<null>(API_ENDPOINTS.SHOP_CHANGE_REQUESTS.STATUS(id), { status, comment }, { signal });
}
