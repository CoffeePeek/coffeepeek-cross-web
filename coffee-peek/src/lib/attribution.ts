import { captureAnalyticsEvent, getAnalyticsIdentity } from './analytics';
import { getAnalyticsConsent } from './analyticsConsent';
import { attributionDevice, externalEntry, publicLinkCode, safeDownloadPath, shareDestination } from './attributionEntry';
import { AttributionRuntime } from './attributionRuntime';

const context = { appVersion: 'unknown', environment: 'development' as 'development' | 'staging' | 'production' };
let currentAccount: string | null = null;
const api = () => import('../api/attribution').then(module => module.attributionApi);
function storage(key: 'localStorage' | 'sessionStorage') { try { return window[key]; } catch { return undefined; } }
let runtime: AttributionRuntime | undefined;
export function getAttribution(): AttributionRuntime {
  return runtime ??= new AttributionRuntime({
    touch: (...args) => api().then(value => value.touch(...args)),
    claim: (...args) => api().then(value => value.claim(...args)),
    revoke: token => api().then(value => value.revoke(token)),
    identity: getAnalyticsIdentity,
    entry: () => externalEntry(window.location.href, document.referrer),
    visible: () => document.visibilityState === 'visible',
    pathname: () => window.location.pathname,
    device: () => attributionDevice(navigator.userAgent, navigator.maxTouchPoints),
    context, session: storage('sessionStorage'), local: storage('localStorage'),
  });
}
export function configureAttribution(appVersion: string, environment: string, userId: string | null) {
  currentAccount = userId;
  context.appVersion = appVersion.slice(0, 64);
  context.environment = environment === 'production' || environment === 'staging' ? environment : 'development';
}
/** Bootstrap before BrowserRouter, auth redirects or SDK initialization. Code is functional context. */
export function readAttributionMarker() {
  const url = new URL(window.location.href);
  const code = publicLinkCode(url.searchParams.get('cp_link'));
  if (code) getAttribution().setCode(code);
  if (url.searchParams.has('cp_link')) {
    url.searchParams.delete('cp_link');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }
}

export async function attributedDownloadPath(channel: string, fallback: string): Promise<string> {
  const runtime = getAttribution();
  const consent = getAnalyticsConsent() === 'accepted';
  const evidence = consent ? runtime.evidence : undefined;
  if (!runtime.code && !evidence) return fallback;
  try {
    const result = await (await api()).download(channel, runtime.code, evidence?.receipt, evidence?.observerToken);
    return safeDownloadPath(result.downloadPath, channel) ? result.downloadPath : fallback;
  } catch {
    if (evidence && runtime.code) {
      try {
        const result = await (await api()).download(channel, runtime.code);
        if (safeDownloadPath(result.downloadPath, channel)) return result.downloadPath;
      } catch { /* Stable functional download remains available. */ }
    }
    return fallback;
  }
}

export async function prepareShareUrl(canonicalPath: string, placement: string): Promise<string> {
  const siteOrigin = typeof window === 'undefined' ? 'https://coffeepeek.by' : window.location.origin;
  const fallback = new URL(canonicalPath.split(/[?#]/, 1)[0], siteOrigin).href;
  const destination = shareDestination(canonicalPath);
  if (!destination || !currentAccount) return fallback;
  try {
    const observer = getAnalyticsConsent() === 'accepted' ? getAttribution().evidence?.observerToken : undefined;
    const result = await (await api()).share(destination, placement, observer);
    const url = new URL(result.publicUrl);
    if (url.origin === window.location.origin && /^\/l\/[A-Za-z0-9_-]{16,128}$/.test(url.pathname) && !url.search && !url.hash) return url.href;
  } catch { /* Sharing canonical content never requires telemetry availability. */ }
  return fallback;
}
export function shareCompleted(placement: string, method: 'system_share' | 'clipboard') {
  if (!runtime?.permitted || getAnalyticsConsent() !== 'accepted') return;
  captureAnalyticsEvent('share_action_completed', { placement, method, attribution_schema_version: 1, attribution_model_version: 1, event_schema_version: 2, event_origin: 'client', platform: 'web' });
}

/** Browser share activation may expire while the functional URL loads. */
export async function sharePublicContent(data: ShareData & { url: string }, placement: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try { await navigator.share(data); shareCompleted(placement, 'system_share'); return 'shared'; }
    catch (error) { if ((error as { name?: string })?.name === 'AbortError') return 'cancelled'; }
  }
  await navigator.clipboard.writeText(data.url);
  shareCompleted(placement, 'clipboard');
  return 'copied';
}
