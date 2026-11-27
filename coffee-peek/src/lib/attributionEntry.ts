import type { AttributionContext, Destination, Entry } from '../api/attribution';

const codePattern = /^[A-Za-z0-9_-]{16,128}$/;
const valuePattern = /^[a-z][a-z0-9_]{0,63}$/;
export const publicLinkCode = (value: string | null): string | undefined => value && codePattern.test(value) ? value : undefined;

/** Coarse, best-effort client categories. No model, hardware ID or raw User-Agent. */
export function attributionDevice(userAgent: string, maxTouchPoints = 0): AttributionContext['device'] {
  const ios = /iPhone|iPad|iPod/i.test(userAgent) || /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
  const android = /Android/i.test(userAgent);
  const os = ios ? 'ios' : android ? 'android' : /Windows/i.test(userAgent) ? 'windows' : /Macintosh|Mac OS X/i.test(userAgent) ? 'macos' : /Linux/i.test(userAgent) ? 'linux' : 'unknown';
  const browser = /Edg(?:e|A|iOS)?\//i.test(userAgent) ? 'edge' : /Firefox|FxiOS/i.test(userAgent) ? 'firefox' : /Chrome|CriOS|Chromium/i.test(userAgent) ? 'chrome' : /Safari/i.test(userAgent) ? 'safari' : 'unknown';
  const deviceType = /iPad/i.test(userAgent) || ios && /Macintosh/i.test(userAgent) || android && !/Mobile/i.test(userAgent) ? 'tablet' : ios || android ? 'mobile' : os !== 'unknown' ? 'desktop' : 'unknown';
  const version = (ios ? /(?:CPU (?:iPhone )?OS|iPhone OS) ([0-9_]{1,32})/i.exec(userAgent) : android ? /Android ([0-9.]{1,32})/i.exec(userAgent) : /Mac OS X ([0-9_]{1,32})/i.exec(userAgent))?.[1]?.replaceAll('_', '.');
  return { os, browser, deviceType, ...(version && /^[0-9]+(?:\.[0-9]+){0,3}$/.test(version) ? { osVersion: version } : {}) };
}

/** Call only after permission. Raw URLs, search terms and private route IDs never leave the browser. */
export function externalEntry(href: string, referrer: string): Entry {
  const url = new URL(href);
  const publicPaths = /^\/(?:shops|roasters|coffees|coffee-shops|users|cities)(?:\/[^/]+)?\/?$/;
  const landingPath = url.pathname === '/' || publicPaths.test(url.pathname) ? url.pathname.slice(0, 512) : '/';
  const utm: Record<string, string> = {};
  for (const field of ['source', 'medium', 'campaign', 'content']) {
    const value = url.searchParams.get(`utm_${field}`)?.trim().toLowerCase();
    if (value && valuePattern.test(value)) utm[field] = value;
  }
  let referrerOrigin: string | undefined;
  try {
    const origin = new URL(referrer);
    if (['http:', 'https:'].includes(origin.protocol) && !origin.username && !origin.password && origin.origin !== url.origin && origin.origin.length <= 255) referrerOrigin = origin.origin;
  } catch { /* Missing or malformed referrer carries no evidence. */ }
  return { kind: 'external', landingPath, ...(Object.keys(utm).length ? { utm } : {}), ...(referrerOrigin ? { referrerOrigin } : {}) };
}

export function shareDestination(pathname: string): Destination | undefined {
  const path = pathname.split(/[?#]/, 1)[0];
  if (path === '/') return { kind: 'home' };
  if (path === '/settings') return { kind: 'home' };
  const catalog = /^\/(shops|roasters|coffees)\/?$/.exec(path);
  if (catalog) return { kind: 'catalog', catalog: catalog[1] as 'shops' | 'roasters' | 'coffees' };
  const entity = /^\/(coffee-shops|shops|roasters|coffees|users)\/([^/]+)\/?$/.exec(path);
  if (entity && entity[2] !== 'new') {
    const types = { 'coffee-shops': 'coffee_shop', shops: 'coffee_shop', roasters: 'roaster', coffees: 'coffee', users: 'user' } as const;
    try { return { kind: 'entity', entityType: types[entity[1] as keyof typeof types], slug: decodeURIComponent(entity[2]) }; } catch { return undefined; }
  }
  const checkIn = /^\/check-ins\/([0-9a-f-]{36})\/?$/i.exec(path);
  if (checkIn) return { kind: 'check_in', id: checkIn[1] };
  return undefined;
}

export function safeDownloadPath(value: string, channel: string): boolean {
  const path = channel === 'google_play' ? 'android' : channel === 'app_store' ? 'ios' : channel === 'apk' ? 'apk' : '';
  return !!path && new RegExp(`^/download/${path}\\?handoff=[A-Za-z0-9_%.-]+$`).test(value);
}
