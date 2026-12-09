import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { getUserRoles, getUserEmail, getUserId, isTokenExpired, hasStaffRole } from '../utils/jwt';
import { TokenManager } from '../api/core/httpClient';
import { ensureFreshAccessToken, LOGGED_OUT_KEY } from '../api/core/interceptors';
import { API_BASE_URL } from '../api/core/apiConfig';
import { logout as apiLogout } from '../api/auth';
import { queryClient } from '../lib/queryClient';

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

function parseStaffUser(token: string | null): AppUser | null {
  if (!token || isTokenExpired(token)) return null;
  const roles = getUserRoles(token);
  if (!hasStaffRole(roles)) return null;
  return {
    id: getUserId(token) ?? '',
    email: getUserEmail(token) ?? '',
    roles,
  };
}

export const UserProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const updateUserFromToken = useCallback((token: string) => {
    const nextUser = parseStaffUser(token);
    if (!nextUser) {
      TokenManager.clearTokens();
      setUser(null);
      return;
    }

    writeLoggedOutFlag(false);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    writeLoggedOutFlag(true);
    TokenManager.clearTokens();
    queryClient.clear();
    setUser(null);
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
        setUser(null);
        return;
      }
      const nextUser = parseStaffUser(token);
      if (!nextUser) {
        clearSession();
        return;
      }
      setUser(nextUser);
    });

    const onStorage = (event: StorageEvent) => {
      if (event.key === LOGGED_OUT_KEY && event.newValue === '1') {
        TokenManager.clearTokens();
        queryClient.clear();
        setUser(null);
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
          setUser(null);
          return;
        }
        const fresh = await ensureFreshAccessToken(API_BASE_URL);
        if (cancelled) return;
        const token = TokenManager.getAccessToken();
        if (fresh && token && !isTokenExpired(token)) {
          updateUserFromToken(token);
        } else {
          TokenManager.clearTokens();
          setUser(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [updateUserFromToken]);

  const roles = user?.roles ?? [];
  const isAdmin = roles.includes('Admin');
  const isModerator = roles.includes('Moderator') || isAdmin;
  const isOwner = roles.includes('Owner');

  return (
    <UserContext.Provider value={{ user, isLoading, isAdmin, isModerator, isOwner, updateUserFromToken, logout, clearSession }}>
      {children}
    </UserContext.Provider>
  );
};
