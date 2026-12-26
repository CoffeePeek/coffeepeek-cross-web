import type { AppDownloadsConfig } from '../api/mobileApp';
import { LEGAL } from '../constants/legal';

export const APP_DOWNLOAD_PATH = '/download/auto';
export type DownloadStore = 'ios' | 'android';
export const APP_DOWNLOAD_URL = new URL(APP_DOWNLOAD_PATH, LEGAL.siteUrl).href;

interface DownloadDevice {
  userAgent: string;
  maxTouchPoints?: number;
}

export function getAutoDownloadPath(
  downloads: AppDownloadsConfig,
  { userAgent, maxTouchPoints = 0 }: DownloadDevice,
): '/download/ios' | '/download/android' | null {
  if (/Windows Phone|Googlebot|bingbot|crawler|spider/i.test(userAgent)) return null;

  const isIOS = /iPhone|iPad|iPod/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  if (isIOS) {
    const store = downloads.ios.appStore;
    return store.available && store.url ? '/download/ios' : null;
  }

  if (/Android/i.test(userAgent)) {
    const store = downloads.android.googlePlay;
    return store.available && store.url ? '/download/android' : null;
  }

  return null;
}

/** Stores to show on a download button: the visitor's own on a phone, every open one on a computer. */
export function getDownloadStores(downloads: AppDownloadsConfig, device: DownloadDevice): DownloadStore[] {
  const target = getAutoDownloadPath(downloads, device);
  if (target) return [target === '/download/ios' ? 'ios' : 'android'];
  // A phone whose store is not open yet must not be offered the other one.
  if (/iPhone|iPad|iPod|Android/i.test(device.userAgent) || (device.maxTouchPoints ?? 0) > 1 && /Macintosh/i.test(device.userAgent)) return [];
  const { ios: { appStore }, android: { googlePlay } } = downloads;
  return [...(appStore.available && appStore.url ? ['ios' as const] : []), ...(googlePlay.available && googlePlay.url ? ['android' as const] : [])];
}
