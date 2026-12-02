import { useLayoutEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { GuestUserProvider, UserProvider } from '../contexts/UserContext';
import { TokenManager } from '../api/core/httpClient';
import { setPublicBrowsing } from '../api/core/webAccessMode';
import { changeCatalogSession } from '../lib/catalogSession';
import { queryClient } from '../lib/queryClient';
import UsernameSessionGate from './UsernameSessionGate';

const accountUtilities = new Set([
  '/login', '/profile/delete', '/confirm-account-deletion', '/confirm-email',
  '/forgot-password', '/reset-password',
]);

/** Account recovery/deletion is isolated from anonymous public viewers. */
export default function WebSessionBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const accountUtility = accountUtilities.has(pathname.replace(/\/+$/, '').toLowerCase());
  const [prepared, setPrepared] = useState<boolean>();

  useLayoutEffect(() => {
    setPublicBrowsing(!accountUtility);
    TokenManager.clearTokens();
    changeCatalogSession(null, true);
    void queryClient.cancelQueries();
    queryClient.clear();
    setPrepared(accountUtility);
  }, [accountUtility]);

  // Do not mount data readers until credentials and the preceding account cache are cleared.
  if (prepared !== accountUtility) return null;
  return accountUtility
    ? <UserProvider><UsernameSessionGate>{children}</UsernameSessionGate></UserProvider>
    : <GuestUserProvider>{children}</GuestUserProvider>;
}
