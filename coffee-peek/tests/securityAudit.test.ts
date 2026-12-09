jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.test',
  API_GATEWAY_URL: 'https://api.test',
  buildUrlWithParams: (url: string) => url,
}));
jest.mock('../src/utils/logger', () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));
jest.mock('../src/utils/errorHandler', () => ({
  getErrorMessageByStatus: (status: number) => `HTTP ${status}`,
}));

import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiRequestError } from '../src/api/core/apiError';
import {
  requestInterceptor,
  responseInterceptor,
  TokenManager,
} from '../src/api/core/interceptors';
import { setPublicBrowsing } from '../src/api/core/webAccessMode';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { logger } from '../src/utils/logger';

describe('interceptors hardening', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    TokenManager.clearTokens();
    setPublicBrowsing(false);
  });

  test.each(['/api/tokens', '/api/users', '/api/password/reset', '/api/users/me/deletion-confirmation'])(
    'redacts sensitive request bodies for %s and strips Authorization when requiresAuth is false',
    (url) => {
      TokenManager.setAccessToken('e30.eyJleHAiOjk5OTk5OTk5OTl9.sig');
      const result = requestInterceptor(
        url,
        {
          method: 'POST',
          headers: { Authorization: 'Bearer stale-header' },
          body: JSON.stringify({ password: 'super-secret-password' }),
        },
        false
      );
      const headers = new Headers(result.headers);
      expect(headers.has('Authorization')).toBe(false);
      expect(jest.mocked(logger.log)).toHaveBeenCalledWith(
        expect.stringContaining(url),
        expect.objectContaining({ body: '[redacted]' })
      );
    }
  );

  test('responseInterceptor throws ApiRequestError on non-JSON error responses', async () => {
    const html502 = new Response('<html>Bad Gateway</html>', {
      status: 502,
      headers: { 'content-type': 'text/html' },
    });
    let caught: unknown;
    try {
      await responseInterceptor(html502, '/api/v1/test');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiRequestError);
    expect((caught as ApiRequestError).status).toBe(502);
  });
});

describe('ErrorBoundary and lazyWithRetry', () => {
  const originalWindow = globalThis.window;
  const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      globalThis.window = originalWindow;
    }
    if (originalSessionStorage) {
      Object.defineProperty(globalThis, 'sessionStorage', originalSessionStorage);
    } else {
      delete (globalThis as Record<string, unknown>).sessionStorage;
    }
  });

  test('ErrorBoundary renders fallback UI on error and resets when resetKey changes', () => {
    const child = createElement('div', null, 'healthy content');
    const boundary = new ErrorBoundary({ resetKey: '/a', children: child });
    expect(renderToStaticMarkup(boundary.render() as React.ReactElement)).toContain('healthy content');

    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });
    boundary.state = { hasError: true };
    const fallbackHtml = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(fallbackHtml).toContain('Что-то пошло не так');
    expect(fallbackHtml).toContain('Повторить');
    expect(fallbackHtml).toContain('На главную');

    const setStateSpy = jest.spyOn(boundary, 'setState').mockImplementation((next) => {
      Object.assign(boundary.state, next);
    });
    // Same resetKey does not clear error state.
    boundary.componentDidUpdate({ resetKey: '/a', children: child });
    expect(setStateSpy).not.toHaveBeenCalled();

    // Changing resetKey resets hasError to false and restores children.
    Object.defineProperty(boundary, 'props', { value: { resetKey: '/b', children: child }, configurable: true });
    boundary.componentDidUpdate({ resetKey: '/a', children: child });
    expect(setStateSpy).toHaveBeenCalledWith({ hasError: false });
    expect(renderToStaticMarkup(boundary.render() as React.ReactElement)).toContain('healthy content');
  });

  test('lazyWithRetry reloads cleanly when sessionStorage throws, and rethrows after prior reload', async () => {
    const reload = jest.fn();
    Object.defineProperty(globalThis, 'window', {
      value: { location: { reload } },
      configurable: true,
    });
    let storageValue: string | null = null;
    let shouldThrowStorage = true;
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: {
        getItem: () => {
          if (shouldThrowStorage) throw new Error('SecurityError');
          return storageValue;
        },
        setItem: (_k: string, v: string) => {
          if (shouldThrowStorage) throw new Error('SecurityError');
          storageValue = v;
        },
        removeItem: () => {
          if (shouldThrowStorage) throw new Error('SecurityError');
          storageValue = null;
        },
      },
      configurable: true,
    });

    const loaders: Array<() => Promise<{ default: React.ComponentType }>> = [];
    jest.spyOn(React, 'lazy').mockImplementation(((loader: () => Promise<{ default: React.ComponentType }>) => {
      loaders.push(loader);
      return (() => null) as unknown as React.LazyExoticComponent<React.ComponentType>;
    }) as typeof React.lazy);

    const { lazyWithRetry } = await import('../src/utils/lazyWithRetry');

    // First failure with broken sessionStorage calls reload without throwing storage error.
    lazyWithRetry(() => Promise.reject(new Error('ChunkLoadError-1')));
    const firstPromise = loaders[0]();
    const outcome = await Promise.race([
      firstPromise.then(() => 'resolved', () => 'rejected'),
      new Promise<string>((resolve) => setTimeout(() => resolve('pending-reload'), 15)),
    ]);
    expect(outcome).toBe('pending-reload');
    expect(reload).toHaveBeenCalledTimes(1);

    // Second failure after reload flag was already set rethrows chunk error cleanly.
    shouldThrowStorage = false;
    storageValue = '1';
    lazyWithRetry(() => Promise.reject(new Error('ChunkLoadError-2')));
    await expect(loaders[1]()).rejects.toThrow('ChunkLoadError-2');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storageValue).toBeNull();
  });
});
