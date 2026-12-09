jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.test',
  API_GATEWAY_URL: 'https://api.test',
  API_ENDPOINTS: {},
  buildUrlWithParams: (url: string) => url,
}));
jest.mock('../src/api/auth', () => ({ logout: jest.fn().mockResolvedValue(undefined) }));

import { act, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot, type Root } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import type { ImportCandidate } from '../src/api/import';
import { DossierMap } from '../src/components/import/DossierMap';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { UserProvider, useUser } from '../src/contexts/UserContext';
import { TokenManager, LOGGED_OUT_KEY } from '../src/api/core/interceptors';
import {
  emptyEnrichment,
  loadImportEnrichment,
  saveImportEnrichment,
} from '../src/utils/linkImportEnrichment';
import {
  safeHrefUrl,
  safeHttpUrl,
  safeInternalRedirect,
  safeYandexEmbedUrl,
} from '../src/utils/safeUrl';

const makeJwt = (roles: string[], expOffsetSeconds = 3600) => {
  const payload = {
    sub: 'user-1',
    email: 'staff@example.com',
    roles,
    exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
  };
  return `e30.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
};

const makeCandidate = (overrides: Partial<ImportCandidate> = {}): ImportCandidate => ({
  id: 'cand-1',
  source: 'Osm',
  externalId: 'node-1',
  importedFromFile: false,
  signals: [],
  queueStatus: 'Pending',
  tagSlugs: [],
  research: {
    instagram: '',
    googleMaps: '',
    yandexMaps: '',
    yandexImages: '',
    osmHistory: '',
  },
  ...overrides,
});

describe('safeUrl helpers', () => {
  test('safeHttpUrl accepts http(s) and rejects unsafe protocols, credentials, and control chars', () => {
    expect(safeHttpUrl(' https://example.com/shop ')).toBe('https://example.com/shop');
    expect(safeHttpUrl('http://coffee.by/menu?a=1')).toBe('http://coffee.by/menu?a=1');
    for (const bad of [
      null,
      undefined,
      '',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://user:pass@example.com/admin',
      'https://example.com/\nset-cookie',
      '/relative/path',
      '//evil.example/path',
    ]) {
      expect(safeHttpUrl(bad)).toBeUndefined();
    }
  });

  test('safeHrefUrl allows single-slash relative URLs but blocks protocol-relative and backslash tricks', () => {
    expect(safeHrefUrl('/media/photo.jpg')).toBe('/media/photo.jpg');
    expect(safeHrefUrl('https://cdn.example.com/app.apk')).toBe('https://cdn.example.com/app.apk');
    expect(safeHrefUrl('//evil.example/phish')).toBeUndefined();
    expect(safeHrefUrl('/\\evil.example/phish')).toBeUndefined();
    expect(safeHrefUrl('javascript:void(0)')).toBeUndefined();
  });

  test('safeYandexEmbedUrl allows only HTTPS Yandex hosts', () => {
    expect(safeYandexEmbedUrl('https://yandex.by/map-widget/v1/?ll=27.56,53.9')).toBe(
      'https://yandex.by/map-widget/v1/?ll=27.56,53.9'
    );
    expect(safeYandexEmbedUrl('http://yandex.by/map-widget/v1/?ll=27.56,53.9')).toBeUndefined();
    expect(safeYandexEmbedUrl('https://evil-yandex.ru/map-widget/v1/')).toBeUndefined();
    expect(safeYandexEmbedUrl('https://yandex.ru.attacker.com/widget')).toBeUndefined();
  });

  test('safeInternalRedirect permits safe router paths and blocks open redirects or auth loops', () => {
    expect(safeInternalRedirect('/shops?page=2')).toBe('/shops?page=2');
    expect(safeInternalRedirect('//evil.example')).toBe('/dashboard');
    expect(safeInternalRedirect('/\\evil.example')).toBe('/dashboard');
    expect(safeInternalRedirect('https://evil.example')).toBe('/dashboard');
    expect(safeInternalRedirect('/login?next=/dashboard')).toBe('/dashboard');
    expect(safeInternalRedirect('/logout')).toBe('/dashboard');
  });
});

describe('DossierMap iframe hardening', () => {
  test('renders sandboxed iframe with no-referrer for valid coordinates', () => {
    const html = renderToStaticMarkup(
      createElement(DossierMap, {
        candidate: makeCandidate({ latitude: 53.9, longitude: 27.56 }),
      })
    );
    expect(html).toContain('<iframe');
    expect(html).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"');
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(html).toContain('https://yandex.ru/map-widget/v1/');
  });

  test('omits iframe when candidate has malicious embed URL and no coordinates', () => {
    const html = renderToStaticMarkup(
      createElement(DossierMap, {
        candidate: makeCandidate({
          research: {
            instagram: '',
            googleMaps: '',
            yandexMaps: 'https://evil.example/maps',
            yandexEmbed: 'https://evil.example/widget',
            yandexImages: '',
            osmHistory: '',
          },
        }),
      })
    );
    expect(html).not.toContain('<iframe');
    expect(html).toContain('Нет координат для карты');
  });
});

describe('JSDOM security behaviors', () => {
  let dom: JSDOM;
  let root: Root;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    TokenManager.clearTokens();
    dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      HTMLElement: dom.window.HTMLElement,
      localStorage: dom.window.localStorage,
      StorageEvent: dom.window.StorageEvent,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    dom.window.localStorage.clear();
    globalThis.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Refresh token is required' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      })
    );
    root = createRoot(dom.window.document.getElementById('root')!);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    globalThis.fetch = originalFetch;
    TokenManager.clearTokens();
  });

  test('UserContext rejects non-staff roles, syncs refreshed tokens, and clears on multi-tab logout', async () => {
    let latestUserCtx: ReturnType<typeof useUser> | null = null;
    function Probe() {
      latestUserCtx = useUser();
      return createElement('div', null, latestUserCtx.user?.roles.join(',') ?? 'anon');
    }

    await act(async () => {
      root.render(createElement(UserProvider, null, createElement(Probe)));
    });
    expect(latestUserCtx!.user).toBeNull();

    // Non-staff user must be rejected and cleared.
    act(() => {
      latestUserCtx!.updateUserFromToken(makeJwt(['User']));
    });
    expect(latestUserCtx!.user).toBeNull();
    expect(TokenManager.getAccessToken()).toBeNull();

    // Staff moderator logs in.
    act(() => {
      latestUserCtx!.updateUserFromToken(makeJwt(['Moderator']));
    });
    expect(latestUserCtx!.user?.roles).toEqual(['Moderator']);
    expect(latestUserCtx!.isModerator).toBe(true);
    expect(latestUserCtx!.isAdmin).toBe(false);

    // Silent token refresh upgrades role via TokenManager.subscribe.
    act(() => {
      TokenManager.setAccessToken(makeJwt(['Admin']));
    });
    expect(latestUserCtx!.user?.roles).toEqual(['Admin']);
    expect(latestUserCtx!.isAdmin).toBe(true);

    // Multi-tab logout storage event clears session.
    act(() => {
      dom.window.dispatchEvent(
        new dom.window.StorageEvent('storage', {
          key: LOGGED_OUT_KEY,
          newValue: '1',
        })
      );
    });
    expect(latestUserCtx!.user).toBeNull();
    expect(TokenManager.getAccessToken()).toBeNull();
  });

  test('ErrorBoundary renders fallback on crash and recovers when resetKey changes', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      function MaybeThrow({ crash }: { crash: boolean }) {
        if (crash) throw new Error('boom');
        return createElement('div', { 'data-testid': 'healthy' }, 'ok');
      }

      await act(async () => {
        root.render(
          createElement(ErrorBoundary, {
            resetKey: '/shops',
            children: createElement(MaybeThrow, { crash: true }),
          })
        );
      });
      expect(dom.window.document.body.textContent).toContain('Не удалось отобразить раздел');

      await act(async () => {
        root.render(
          createElement(ErrorBoundary, {
            resetKey: '/users',
            children: createElement(MaybeThrow, { crash: false }),
          })
        );
      });
      expect(dom.window.document.body.textContent).toContain('ok');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  test('linkImportEnrichment bounds cache to 80 entries and evicts oldest half on QuotaExceededError', () => {
    const enrichment = emptyEnrichment();
    for (let i = 0; i < 85; i++) {
      saveImportEnrichment(`key-${i}`, enrichment, ['specialty'], `https://example.com/${i}`);
    }
    expect(loadImportEnrichment('key-0')).toBeUndefined();
    expect(loadImportEnrichment('key-84')?.tagSlugs).toEqual(['specialty']);
    const rawIndex = dom.window.localStorage.getItem('coffeepeek-import-enrichment-v2:__index');
    expect(JSON.parse(rawIndex!)).toHaveLength(80);

    // Simulate QuotaExceededError on first write of the new payload, succeeding on retry after eviction.
    const proto = Object.getPrototypeOf(dom.window.localStorage);
    const originalSetItem = proto.setItem;
    let firstPayloadWrite = true;
    proto.setItem = function (key: string, value: string) {
      if (firstPayloadWrite && key === 'coffeepeek-import-enrichment-v2:quota-key') {
        firstPayloadWrite = false;
        throw new Error('QuotaExceededError');
      }
      return originalSetItem.call(this, key, value);
    };
    try {
      expect(() =>
        saveImportEnrichment('quota-key', enrichment, ['roastery'], 'https://example.com/quota')
      ).not.toThrow();
      expect(loadImportEnrichment('quota-key')?.tagSlugs).toEqual(['roastery']);
    } finally {
      proto.setItem = originalSetItem;
    }
  });
});
