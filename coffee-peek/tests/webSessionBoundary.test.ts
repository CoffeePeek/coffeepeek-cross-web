jest.mock('../src/api/core/apiConfig', () => ({
  API_BASE_URL: 'https://api.test',
  API_GATEWAY_URL: 'https://api.test',
  buildUrlWithParams: (url: string) => url,
}));
jest.mock('../src/utils/logger', () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('../src/utils/errorHandler', () => ({
  getErrorMessageByStatus: (status: number) => `HTTP ${status}`,
}));
jest.mock('react-router-dom', () => ({
  useLocation: jest.fn(() => ({ pathname: '/' })),
}));
jest.mock('../src/contexts/UserContext', () => ({
  UserProvider: ({ children }: { children?: unknown }) => children ?? null,
  GuestUserProvider: ({ children }: { children?: unknown }) => children ?? null,
}));
jest.mock('../src/components/UsernameSessionGate', () => ({
  __esModule: true,
  default: ({ children }: { children?: unknown }) => children ?? null,
}));
jest.mock('../src/components/SessionRealtime', () => ({
  __esModule: true,
  default: () => null,
}));

import React, { createElement } from 'react';
import { useLocation } from 'react-router-dom';
import WebSessionBoundary from '../src/components/WebSessionBoundary';
import { GuestUserProvider, UserProvider } from '../src/contexts/UserContext';
import { isPublicBrowsing, setPublicBrowsing } from '../src/api/core/webAccessMode';

function containsChild(node: unknown, target: unknown): boolean {
  if (node === target) return true;
  if (Array.isArray(node)) return node.some((item) => containsChild(item, target));
  if (React.isValidElement<{ children?: unknown }>(node)) {
    return containsChild(node.props.children, target);
  }
  return false;
}

describe('WebSessionBoundary route isolation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setPublicBrowsing(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    setPublicBrowsing(false);
  });

  const evaluateAtRoute = (pathname: string) => {
    jest.mocked(useLocation).mockReturnValue({
      pathname,
      search: '',
      hash: '',
      state: null,
      key: 'test',
    });
    let preparedState: unknown;
    const setPrepared = jest.fn((next: unknown) => {
      preparedState = next;
    });
    jest.spyOn(React, 'useState').mockImplementation((() => [preparedState, setPrepared]) as typeof React.useState);
    jest.spyOn(React, 'useLayoutEffect').mockImplementation((effect) => {
      effect();
    });

    const child = createElement('span', { 'data-route-child': 'ok' }, 'child');
    // First pass runs useLayoutEffect -> setPrepared(mode); second pass renders with prepared === mode.
    const firstPass = WebSessionBoundary({ children: child });
    expect(firstPass).toBeNull();
    const tree = WebSessionBoundary({ children: child });
    return { tree, child };
  };

  test.each(['/confirm-email', '/reset-password', '/forgot-password', '/confirm-account-deletion'])(
    'recovery route %s mounts UserProvider directly around children without UsernameSessionGate',
    (route) => {
      const { tree, child } = evaluateAtRoute(route);
      expect(isPublicBrowsing()).toBe(false);
      expect(React.isValidElement(tree)).toBe(true);
      const rootEl = tree as React.ReactElement<{ children?: unknown[] }>;
      expect(rootEl.type).toBe(UserProvider);
      const children = Array.isArray(rootEl.props.children) ? rootEl.props.children : [rootEl.props.children];
      const suspenseNode = children[0] as React.ReactElement<{ children?: unknown }>;
      expect(suspenseNode.type).toBe(React.Suspense);
      // Only SessionRealtime is inside Suspense; route children are direct children of UserProvider.
      expect(containsChild(suspenseNode, child)).toBe(false);
      expect(containsChild(children[1], child)).toBe(true);
    }
  );

  test.each(['/login', '/profile/delete', '/profile/newsletter'])(
    'authenticated utility route %s mounts UserProvider and wraps children inside Suspense gate',
    (route) => {
      const { tree, child } = evaluateAtRoute(route);
      expect(isPublicBrowsing()).toBe(false);
      expect(React.isValidElement(tree)).toBe(true);
      const rootEl = tree as React.ReactElement<{ children?: unknown }>;
      expect(rootEl.type).toBe(UserProvider);
      const suspenseNode = rootEl.props.children as React.ReactElement<{ children?: unknown[] }>;
      expect(suspenseNode.type).toBe(React.Suspense);
      const suspenseChildren = Array.isArray(suspenseNode.props.children)
        ? suspenseNode.props.children
        : [suspenseNode.props.children];
      // Second element inside Suspense is UsernameSessionGate wrapping route children.
      expect(suspenseChildren).toHaveLength(2);
      expect(containsChild(suspenseChildren[1], child)).toBe(true);
    }
  );

  test.each(['/coffee-shops/1801', '/privacy'])('public route %s mounts GuestUserProvider without restoring a session', (route) => {
    const { tree, child } = evaluateAtRoute(route);
    expect(isPublicBrowsing()).toBe(true);
    expect(React.isValidElement(tree)).toBe(true);
    const rootEl = tree as React.ReactElement<{ children?: unknown }>;
    expect(rootEl.type).toBe(GuestUserProvider);
    expect(containsChild(rootEl.props.children, child)).toBe(true);
  });

  test.each([['/', GuestUserProvider], ['/login', null]])(
    'a prerendered document renders %s immediately only when it is public',
    (pathname, provider) => {
      jest.mocked(useLocation).mockReturnValue({ pathname, search: '', hash: '', state: null, key: 'test' });
      jest.spyOn(React, 'useState').mockImplementation(((initial: unknown) => [initial, jest.fn()]) as unknown as typeof React.useState);
      jest.spyOn(React, 'useLayoutEffect').mockImplementation(() => undefined);
      const tree = WebSessionBoundary({ children: 'child', prerendered: true }) as React.ReactElement | null;
      expect(tree?.type ?? null).toBe(provider);
    }
  );
});
