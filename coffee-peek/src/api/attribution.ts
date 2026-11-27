import { httpClient } from './core/httpClient';

export type Destination =
  | { kind: 'home' }
  | { kind: 'catalog'; catalog: 'shops' | 'roasters' | 'coffees' }
  | { kind: 'entity'; entityType: 'coffee_shop' | 'roaster' | 'coffee' | 'user'; slug: string }
  | { kind: 'check_in'; id: string };
export type Entry = { kind: 'tracked_link'; code: string } | {
  kind: 'external'; landingPath: string;
  utm?: { source?: string; medium?: string; campaign?: string; content?: string };
  referrerOrigin?: string;
};
export interface AttributionContext {
  platform: 'web'; appVersion: string; environment: 'development' | 'staging' | 'production';
  permissionBasis: 'browser_opt_in'; permissionPolicyVersion: 'acquisition-v1';
  sdkDistinctId: string; sessionId?: string;
  device?: { os: 'ios' | 'android' | 'windows' | 'macos' | 'linux' | 'other' | 'unknown'; osVersion?: string; browser: 'safari' | 'chrome' | 'firefox' | 'edge' | 'other' | 'unknown'; deviceType: 'mobile' | 'tablet' | 'desktop' | 'unknown' };
}
export interface Touch {
  touchId: string; receipt: string; receiptExpiresAtUtc: string;
  observerToken: string; observerTokenExpiresAtUtc: string;
}
export interface Capabilities { analyticsEnabled: boolean; supportedMajorVersions: number[]; guestPlatforms: string[] }
export interface AnalyticsPreference { accountId: string; enabled: boolean; updatedAtUtc: string | null }

const base = '/api/v1/attribution';
const config = (key?: string, observer?: string, signal?: AbortSignal) => ({
  requiresAuth: false, signal, cache: 'no-store' as const,
  referrerPolicy: 'no-referrer' as const,
  headers: { ...(key ? { 'Idempotency-Key': key } : {}), ...(observer ? { 'X-Attribution-Observer': observer } : {}) },
});
export const attributionApi = {
  capabilities: async (signal?: AbortSignal) => (await httpClient.get<Capabilities>(`${base}/capabilities`, config(undefined, undefined, signal))).data,
  preference: async (signal?: AbortSignal) => (await httpClient.get<AnalyticsPreference>('/api/Users/me/analytics-preference', { signal, cache: 'no-store' })).data,
  setPreference: async (accountId: string, enabled: boolean) => (await httpClient.put<AnalyticsPreference>('/api/Users/me/analytics-preference', { accountId, enabled, onlyIfUnset: false })).data,
  resolve: async (code: string, signal?: AbortSignal) => (await httpClient.post<{ canonicalPath: string; trackingEnabled: boolean }>(`${base}/resolve`, { contractVersion: 1, code }, config(crypto.randomUUID(), undefined, signal))).data,
  touch: async (entry: Entry, context: AttributionContext, key: string, observer?: string, signal?: AbortSignal) =>
    (await httpClient.post<Touch>(`${base}/touches`, { contractVersion: 1, observationId: key, entry, context }, config(key, observer, signal))).data,
  claim: async (receipt: string, context: AttributionContext, key: string, observer: string, signal?: AbortSignal) =>
    (await httpClient.post(`${base}/claim`, { contractVersion: 1, receipt, context }, config(key, observer, signal))).data,
  revoke: async (observer: string) => { await httpClient.delete(`${base}/observer`, { ...config(undefined, observer, AbortSignal.timeout(4000)), skipAuthHeader: true, credentials: 'omit' }); },
  share: async (destination: Destination, placement: string, observer?: string) =>
    (await httpClient.post<{ publicUrl: string }>('/api/v1/share-links', { destination, placement }, config(crypto.randomUUID(), observer, AbortSignal.timeout(2500)))).data,
  download: async (channel: string, code?: string, receipt?: string, observer?: string) =>
    (await httpClient.post<{ downloadPath: string }>(`${base}/download-intents`, { contractVersion: 1, channel, ...(code ? { code } : {}), ...(receipt ? { receipt } : {}) }, config(crypto.randomUUID(), observer, AbortSignal.timeout(2000)))).data,
};
