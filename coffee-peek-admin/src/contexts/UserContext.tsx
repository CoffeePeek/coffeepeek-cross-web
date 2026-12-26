import { useQuery } from '@tanstack/react-query';
import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { getUserRoles, getUserEmail, getUserId, isTokenExpired, hasStaffRole } from '../utils/jwt';
import { TokenManager } from '../api/core/httpClient';
import { ensureFreshAccessToken, LOGGED_OUT_KEY } from '../api/core/interceptors';
import { API_BASE_URL } from '../api/core/apiConfig';
import { logout as apiLogout } from '../api/auth';
import { queryClient } from '../lib/queryClient';
import { ownerAccessQuery } from '../lib/ownerAccess';

function readLoggedOutFlag(): boolean {
  try {
    return globalThis.localStorage?.getItem(LOGGED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeLoggedOutFlag(loggedOut: boolean): void {
  try {
    if (loggedOut) globalThis.localStorage?.setItem(LOGGED_OUT_KEY, '1');
    else globalThis.localStorage?.removeItem(LOGGED_OUT_KEY);
  } catch {
    // Storage can be unavailable in private/restricted browser contexts.
  }
}

export interface AppUser {
  id: string;
  email: string;
  roles: string[];
}

interface UserContextType {
  user: AppUser | null;
  isLoading: boolean;
  isAdmin: boolean;
  isModerator: boolean;
  isOwner: boolean;
  /** Set only while shop ownership is still unknown: being checked, or the check failed. */
  ownerCheck?: 'pending' | 'error';
  retryOwnerCheck: () => void;
  updateUserFromToken: (token: string) => void;
  logout: () => Promise<void>;
  clearSession: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) throw new Error('useUser must be used within UserProvider');
  return context;
};

function parseUser(token: string | null): AppUser | null {
  if (!token || isTokenExpired(token)) return null;
  return {
    id: getUserId(token) ?? '',
    email: getUserEmail(token) ?? '',
    roles: getUserRoles(token),
  };
}

export const UserProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Anyone signed in; exposed as `user` only once access to the panel is confirmed below.
  const [session, setSession] = useState<AppUser | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  const updateUserFromToken = useCallback((token: string) => {
    const nextUser = parseUser(token);
    if (!nextUser) {
      TokenManager.clearTokens();
      setSession(null);
      return;
    }

    writeLoggedOutFlag(false);
    setSession(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    writeLoggedOutFlag(true);
    TokenManager.clearTokens();
    queryClient.clear();
    setSession(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // Keep the browser logged out even if the server is temporarily unavailable.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    const unsubscribeTokens = TokenManager.subscribe((token) => {
      if (!token) {
        setSession(null);
        return;
      }
      const nextUser = parseUser(token);
      if (!nextUser) {
        clearSession();
        return;
      }
      setSession(nextUser);
    });

    const onStorage = (event: StorageEvent) => {
      if (event.key === LOGGED_OUT_KEY && event.newValue === '1') {
        TokenManager.clearTokens();
        queryClient.clear();
        setSession(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribeTokens();
      window.removeEventListener('storage', onStorage);
    };
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      try {
        if (readLoggedOutFlag()) {
          TokenManager.clearTokens();
          setSession(null);
          return;
        }
        const fresh = await ensureFreshAccessToken(API_BASE_URL);
        if (cancelled) return;
        const token = TokenManager.getAccessToken();
        if (fresh && token && !isTokenExpired(token)) {
          updateUserFromToken(token);
        } else {
          TokenManager.clearTokens();
          setSession(null);
        }
      } finally {
        if (!cancelled) setIsRestoring(false);
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [updateUserFromToken]);

  const roles = session?.roles ?? [];
  const isAdmin = roles.includes('Admin');
  const isModerator = roles.includes('Moderator') || isAdmin;
  const hasOwnerRole = roles.includes('Owner');
  // Admins already edit every shop, so they need no ownership check.
  const needsOwnerCheck = Boolean(session) && !isAdmin && !hasOwnerRole;
  const ownership = useQuery({ ...ownerAccessQuery(session?.id ?? ''), enabled: needsOwnerCheck }, queryClient);
  const isOwner = hasOwnerRole || (needsOwnerCheck && ownership.data === true);
  const ownerCheck = needsOwnerCheck && ownership.data === undefined
    ? (ownership.isError && !ownership.isFetching ? 'error' as const : 'pending' as const)
    : undefined;
  const isStaff = hasStaffRole(roles);
  const user = isStaff || isOwner ? session : null;
  const isLoading = isRestoring || (!isStaff && ownerCheck === 'pending');
  const { refetch } = ownership;
  const retryOwnerCheck = useCallback(() => void refetch(), [refetch]);

  return (
    <UserContext.Provider value={{ user, isLoading, isAdmin, isModerator, isOwner, ownerCheck, retryOwnerCheck, updateUserFromToken, logout, clearSession }}>
      {children}
    </UserContext.Provider>
  );
};
