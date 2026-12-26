import { lazy, Suspense, useLayoutEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { GuestUserProvider, UserProvider } from '../contexts/UserContext';
import { TokenManager } from '../api/core/httpClient';
import { setPublicBrowsing } from '../api/core/webAccessMode';
import { changeCatalogSession } from '../lib/catalogSession';
import { queryClient } from '../lib/queryClient';
import { NEWSLETTER_PREFERENCES_PATH } from '../constants/legalRoutes';

const UsernameSessionGate = lazy(() => import('./UsernameSessionGate'));
const SessionRealtime = lazy(() => import('./SessionRealtime'));

const authenticatedUtilities = new Set(['/login', '/profile/delete', NEWSLETTER_PREFERENCES_PATH]);
const recoveryUtilities = new Set([
  '/confirm-email', '/confirm-account-deletion', '/forgot-password', '/reset-password',
]);

/** Account recovery/deletion is isolated from anonymous public viewers. */
export default function WebSessionBoundary({ children, prerendered = false }: { children: ReactNode; prerendered?: boolean }) {
  const { pathname } = useLocation();
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const mode: 'authenticated' | 'recovery' | 'public' = authenticatedUtilities.has(normalized)
    ? 'authenticated'
    : recoveryUtilities.has(normalized)
      ? 'recovery'
      : 'public';
  // A prerendered public page hydrates in place: a fresh document has no session or cache to clear.
  const [prepared, setPrepared] = useState<'authenticated' | 'recovery' | 'public' | undefined>(
    prerendered && mode === 'public' ? mode : undefined,
  );

  useLayoutEffect(() => {
    if (prepared === mode) return;
    setPublicBrowsing(mode === 'public');
    TokenManager.clearTokens();
    changeCatalogSession(null, true);
    void queryClient.cancelQueries();
    queryClient.clear();
    setPrepared(mode);
  }, [mode, prepared]);

  // Do not mount data readers until credentials and the preceding account cache are cleared.
  if (prepared !== mode) return null;
  if (mode === 'authenticated') {
    return (
      <UserProvider>
        <Suspense fallback={null}>
          <SessionRealtime />
          <UsernameSessionGate>{children}</UsernameSessionGate>
        </Suspense>
      </UserProvider>
    );
  }
  if (mode === 'recovery') {
    return (
      <UserProvider>
        <Suspense fallback={null}>
          <SessionRealtime />
        </Suspense>
        {children}
      </UserProvider>
    );
  }
  return <GuestUserProvider>{children}</GuestUserProvider>;
}
