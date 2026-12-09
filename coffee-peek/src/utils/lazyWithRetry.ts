import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_KEY = 'cp:chunk-reload';

/**
 * Like React.lazy, but on failed dynamic import (typical after a deploy when
 * hashed chunks are gone) reloads once so the browser picks up fresh index.html.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- страницы с разными пропсами
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await factory();
      try {
        globalThis.sessionStorage?.removeItem(RELOAD_KEY);
      } catch {
        // Storage can be blocked in restricted browser contexts.
      }
      return mod;
    } catch (err) {
      let alreadyReloaded = false;
      try {
        alreadyReloaded = globalThis.sessionStorage?.getItem(RELOAD_KEY) === '1';
        if (!alreadyReloaded && typeof window !== 'undefined') {
          globalThis.sessionStorage?.setItem(RELOAD_KEY, '1');
        }
      } catch {
        // Proceed without storage guard if blocked.
      }
      if (!alreadyReloaded && typeof window !== 'undefined') {
        window.location.reload();
        // Keep Suspense pending while the page reloads.
        return new Promise(() => {});
      }
      try {
        globalThis.sessionStorage?.removeItem(RELOAD_KEY);
      } catch {
        // Ignore storage errors.
      }
      throw err;
    }
  });
}
