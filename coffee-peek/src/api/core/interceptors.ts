/**
 * Интерцепторы для HTTP запросов
 * Обрабатывают токены, ошибки и логирование
 */

import { type ApiErrorResponse, ApiRequestError } from './apiError';
import { getErrorMessageByStatus } from '../../utils/errorHandler';
import { logger } from '../../utils/logger';
import { isTokenExpired } from '../../utils/jwt';
import { normalizeCheckInDto } from './checkInNormalize';
import { invalidateProtectedPhotos } from '../../lib/photoSession';
import { normalizeDayOfWeek } from '../../utils/shopUtils';
import { reportServerFailure } from '../../lib/serverAvailability';
import { isPublicBrowsing } from './webAccessMode';

/**
 * Token Manager для работы с токенами аутентификации
 */
export class TokenManager {
  private static accessToken: string | null = null;
  private static revision = 0;
  static getRevision(): number { return this.revision; }

  static getAccessToken(): string | null {
    return this.accessToken;
  }

  static setAccessToken(accessToken: string): void {
    this.revision++;
    this.accessToken = accessToken;
    invalidateProtectedPhotos();
    sessionAbsent = false;
  }

  static clearTokens(): void {
    this.revision++;
    this.accessToken = null;
    invalidateProtectedPhotos();
  }

  static isAuthenticated(): boolean {
    return !!this.getAccessToken();
  }
}

// Remove credentials persisted by older builds. Browser auth now keeps the
// short-lived access token in memory and the refresh token in an HttpOnly cookie.
try {
  globalThis.localStorage?.removeItem('accessToken');
  globalThis.localStorage?.removeItem('refreshToken');
} catch {
  // Storage can be unavailable in private/restricted browser contexts.
}

const TOKEN_PATH = '/api/tokens';

export const LOGGED_OUT_KEY = 'coffeepeek:logged-out';

/** ok — новый токен; rejected — сервер отверг refresh (сессии нет); error — сеть/5xx/429, сессия может быть жива. */
export type RefreshResult = 'ok' | 'rejected' | 'error';

let refreshInFlight: Promise<RefreshResult> | null = null;
// Сервер уже сказал, что refresh-cookie нет — не дёргаем PUT /api/tokens перед каждым запросом анонима.
let sessionAbsent = false;

function isLoggedOutFlagSet(): boolean {
  try {
    return globalThis.localStorage?.getItem(LOGGED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function isAuthTokenEndpoint(endpoint: string): boolean {
  return endpoint === TOKEN_PATH || endpoint.startsWith(`${TOKEN_PATH}/`);
}

export function pickAuthTokens(payload: unknown): { accessToken?: string; refreshToken?: string } {
  if (!payload || typeof payload !== 'object') return {};
  const data = payload as Record<string, unknown>;
  const accessToken =
    (typeof data.accessToken === 'string' && data.accessToken) ||
    (typeof data.AccessToken === 'string' && data.AccessToken) ||
    undefined;
  const refreshToken =
    (typeof data.refreshToken === 'string' && data.refreshToken) ||
    (typeof data.RefreshToken === 'string' && data.RefreshToken) ||
    undefined;
  return { accessToken, refreshToken };
}

async function isRefreshRejected(response: Response): Promise<boolean> {
  if (response.status === 401 || response.status === 403) return true;
  if (response.status !== 400) return false;
  try {
    const body = await response.json() as { message?: unknown } | null;
    return body?.message === 'Refresh token is required';
  } catch {
    return false;
  }
}

async function performRefresh(baseURL: string): Promise<RefreshResult> {
  const revision = TokenManager.getRevision();
  try {
    const response = await fetch(`${baseURL}${TOKEN_PATH}`, {
      method: 'PUT',
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
    if (revision !== TokenManager.getRevision()) return 'error';
    reportServerFailure(response.status);
    const rejected = await isRefreshRejected(response);
    if (revision !== TokenManager.getRevision()) return 'error';
    if (rejected) {
      sessionAbsent = true;
      return 'rejected';
    }
    if (!response.ok) return 'error';

    const json = await response.json();
    if (revision !== TokenManager.getRevision()) return 'error';
    const payload = json?.data ?? json;
    const tokens = pickAuthTokens(payload);
    if (!tokens.accessToken) return 'error';

    TokenManager.setAccessToken(tokens.accessToken);
    return 'ok';
  } catch (err) {
    logger.error('[Auth] Refresh failed', err);
    return 'error';
  }
}

export function tryRefreshAccessToken(baseURL: string): Promise<RefreshResult> {
  if (isPublicBrowsing()) return Promise.resolve('rejected');
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = performRefresh(baseURL).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function ensureFreshAccessToken(baseURL: string): Promise<boolean> {
  if (isPublicBrowsing()) return false;
  const access = TokenManager.getAccessToken();
  if (access && !isTokenExpired(access)) return true;
  // Нет токена в памяти и сессии заведомо нет (явный выход или refresh уже отвергнут) — не восстанавливаем её молча.
  if (!access && (sessionAbsent || isLoggedOutFlagSet())) return false;
  return (await tryRefreshAccessToken(baseURL)) === 'ok';
}

export function requestInterceptor(
  url: string,
  options: RequestInit & { skipAuthHeader?: boolean },
  requiresAuth: boolean = true
): RequestInit {
  const headers = new Headers(options.headers);
  const anonymous = isPublicBrowsing();
  if (anonymous || !requiresAuth) headers.delete('Authorization');

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !(options.body instanceof URLSearchParams)
  ) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  // Добавляем Authorization заголовок если токен доступен
  // Даже для публичных эндпоинтов токен нужен для персонализации (isVisited и т.д.)
  const token = TokenManager.getAccessToken();
  if (token && requiresAuth && !options.skipAuthHeader && !anonymous) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  logger.log(`[API Request] ${options.method || 'GET'} ${url}`, {
    headers: Object.fromEntries(Array.from(headers.entries(), ([name, value]) => [name, ['authorization', 'x-attribution-observer'].includes(name.toLowerCase()) ? '[redacted]' : value])),
    body: /\/tokens\b|\/users\b|\/password\/|\/deletion-confirmation|\/attribution\/|\/share-links/.test(url) ? '[redacted]' : options.body,
  });

  const { skipAuthHeader: _skipAuthHeader, ...fetchOptions } = options;
  return {
    ...fetchOptions,
    credentials: anonymous ? 'omit' : fetchOptions.credentials ?? 'include',
    headers,
  };
}

export async function responseInterceptor<T>(
  response: Response,
  url: string
): Promise<T> {
  if (response.status === 204) return {} as T;
  const contentType = response.headers.get('content-type');

  logger.log(`[API Response] ${response.status} ${url}`, {
    ok: response.ok,
    contentType,
  });

  if (!contentType?.includes('application/json')) {
    if (response.ok) {
      return {} as T;
    }

    throw createApiError(response.status, getErrorMessageByStatus(response.status));
  }

  const data = await response.json().catch(error => {
    if (response.ok) throw error;
    return null;
  });

  if (!response.ok) {
    const errorBody: ApiErrorResponse = {
      isSuccess: false,
      message: data?.message || getErrorMessageByStatus(response.status),
      errorCode: data?.errorCode,
      errors: data?.errors,
    };

    throw new ApiRequestError(response.status, errorBody);
  }

  const isSuccess =
    data.success !== false &&
    (data.isSuccess === true || data.success === true);

  if (!isSuccess) {
    const errorBody: ApiErrorResponse = {
      isSuccess: false,
      message: data.message || getErrorMessageByStatus(response.status) || 'Запрос не выполнен',
      errorCode: data.errorCode,
      errors: data.errors,
    };

    throw new ApiRequestError(response.status, errorBody);
  }

  return data;
}

export function normalizeResponseData<T>(data: any): T {
  if (!data || typeof data !== 'object') {
    return data;
  }

  data = normalizePublicDto(data.shopDto ?? data);
  if ('name' in data && ('shopContact' in data || 'schedules' in data || 'beans' in data || 'checkIns' in data || 'userCheckIns' in data)) {
    return normalizeCoffeeShopData(data) as T;
  }
  return data;
}

/** UI keys named id are slugs for public entities; service IDs remain unchanged. */
export function normalizePublicDto(data: any): any {
  if (Array.isArray(data)) return data.map(normalizePublicDto);
  if (!data || typeof data !== 'object' || ('slug' in data && 'canonicalPath' in data)) return data;
  if ('visibility' in data && 'moderationState' in data) return normalizeCheckInDto(data);
  const result: any = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, normalizePublicDto(value)]));
  const address = data.address && typeof data.address === 'object' ? data.address : null;
  if (address?.slug) {
    result.publicAddress = address;
    result.id ??= address.slug;
    result.canonicalPath = address.canonicalPath;
  } else if (typeof data.slug === 'string') result.id ??= data.slug;
  if (data.coverPhoto && typeof data.coverPhoto === 'object') result.photoUrl ??= data.coverPhoto.urls?.card ?? data.coverPhoto.fullUrl;
  if ('city' in data) result.cityId = data.city?.slug ?? '';
  if ('shop' in data && typeof data.shop !== 'string') {
    result.shopId = data.shop?.slug ?? '';
    result.coffeeShopId = result.shopId;
  }
  if ('author' in data) result.userId = data.author?.slug ?? '';
  if ('primaryZone' in data) result.primaryZoneId = data.primaryZone?.slug ?? null;
  return result;
}

/**
 * Интерфейсы для нормализации данных API
 */
interface BackendSchedule {
  dayOfWeek: number | string;
  isClosed?: boolean;
  intervals?: Array<{
    openTime: string;
    closeTime: string;
  }>;
  openTime?: string;
  closeTime?: string;
}

interface BackendShopContact {
  phoneNumber?: string;
  phone?: string;
  email?: string;
  siteLink?: string;
  website?: string;
  instagramLink?: string;
  instagram?: string;
}

interface BackendShopData {
  id?: string;
  name?: string;
  address?: string;
  Address?: string;
  notValidatedAddress?: string;
  coffeeBeans?: unknown[];
  shopContact?: BackendShopContact | null;
  schedules?: BackendSchedule[];
  [key: string]: unknown;
}

/**
 * Нормализует данные кофейни из формата API в формат, ожидаемый фронтендом
 */
function normalizeCoffeeShopData(shop: BackendShopData | unknown): Record<string, unknown> {
  if (!shop || typeof shop !== 'object') {
    return shop as Record<string, unknown>;
  }

  const shopData = shop as BackendShopData;
  const normalized: Record<string, unknown> = { ...shopData };
  if (shopData.address && typeof shopData.address === 'object') {
    normalized.publicAddress = shopData.address;
    normalized.address = (shopData.location as { address?: string } | undefined)?.address;
  }

  if (normalized.menu === undefined && 'Menu' in shopData) {
    normalized.menu = shopData.Menu;
  }

  // Flatten location.address → address for list cards / legacy fields
  const loc = (shopData as { location?: { address?: string } }).location;
  if (loc?.address && !normalized.address) {
    normalized.address = loc.address;
  }

  // Нормализуем адрес: на бэкенде может быть "address" или "Address", на фронтенде для модерации используется "notValidatedAddress"
  if (typeof normalized.address === 'string' && !('notValidatedAddress' in shop)) {
    normalized.notValidatedAddress = normalized.address;
  } else if ('Address' in shop && !('notValidatedAddress' in shop)) {
    normalized.notValidatedAddress = shop.Address;
  }

  // Переименовываем coffeeBeans в beans
  if ('coffeeBeans' in shop && Array.isArray(shop.coffeeBeans)) {
    normalized.beans = shop.coffeeBeans;
    delete normalized.coffeeBeans;
  }

  // Нормализуем shopContact
  if ('shopContact' in shopData && shopData.shopContact) {
    const contact = shopData.shopContact as BackendShopContact;
    normalized.shopContact = {
      phone: contact.phoneNumber || contact.phone,
      email: contact.email,
      website: contact.siteLink || contact.website,
      instagram: contact.instagramLink || contact.instagram,
    };
  }

  // Нормализуем schedules
  if ('schedules' in shopData && Array.isArray(shopData.schedules)) {
    const closedScheduleDays: number[] = Array.isArray(shopData.closedScheduleDays)
      ? shopData.closedScheduleDays.filter((day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6) : [];
    normalized.schedules = shopData.schedules.flatMap((schedule: BackendSchedule) => {
      const nested = Array.isArray(schedule.intervals);
      const rawDay = String(schedule.dayOfWeek).trim();
      const dayOfWeek = nested && /^[0-6]$/.test(rawDay)
        ? (Number(rawDay) + 6) % 7 // System.DayOfWeek starts with Sunday.
        : normalizeDayOfWeek(schedule.dayOfWeek);
      if (dayOfWeek === null) return [];
      if (schedule.isClosed) { closedScheduleDays.push(dayOfWeek); return []; }
      const intervals = schedule.intervals ?? [schedule];
      return intervals.flatMap(({ openTime, closeTime }) => openTime && closeTime ? [{
        dayOfWeek,
        openTime: openTime.slice(0, 5),
        closeTime: closeTime.slice(0, 5),
      }] : []);
    });
    normalized.closedScheduleDays = [...new Set(closedScheduleDays)];
  }

  if ('checkIns' in shop && Array.isArray(shop.checkIns)) {
    normalized.checkIns = shop.checkIns.map(normalizeCheckInDto);
  }

  const userCheckIns = shopData.userCheckIns ?? shopData.UserCheckIns;
  if (Array.isArray(userCheckIns)) {
    normalized.userCheckIns = userCheckIns.map((checkIn: any) => normalizeCheckInDto(checkIn));
  }

  // Нормализуем photos
  if ('photos' in shop && Array.isArray(shop.photos)) {
    normalized.photos = shop.photos;
    // Также создаем imageUrls для обратной совместимости
    if (!normalized.imageUrls) {
      normalized.imageUrls = shop.photos.map((photo: any) => photo.url || photo.thumbnailUrl || '');
    }
  }

  return normalized;
}

function createApiError(status: number, message: string): ApiRequestError {
  return new ApiRequestError(status, {
    isSuccess: false,
    message,
  });
}
