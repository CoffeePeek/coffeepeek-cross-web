import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { getUserRoles, getUserEmail, getUserId, isEmailVerified } from '../utils/jwt';
import { TokenManager } from '../api/core/httpClient';
import { tryRefreshAccessToken, LOGGED_OUT_KEY } from '../api/core/interceptors';
import { API_BASE_URL } from '../api/core/apiConfig';
import { getProfile, selectUsername, logout as apiLogout, type UserProfile } from '../api/auth';
import { queryClient } from '../lib/queryClient';
import { changeCatalogSession, getCatalogScope } from '../lib/catalogSession';
import { UsernameSession, type UsernameSessionState } from '../lib/usernameSession';

export interface AppUser {
  address?: UserProfile['address'];
  id: string | null;
  email: string | null;
  userName?: string;
  avatarUrl?: string;
  roles: string[];
  emailConfirmed: boolean;
}

interface UserContextType {
  user: AppUser | null;
  isLoading: boolean;
  usernameSession: UsernameSessionState<UserProfile>;
  selectUsername: (username: string) => Promise<void>;
  retrySession: () => void;
  updateUserFromToken: (token: string) => void;
  updateUserProfile: () => void;
  logout: () => Promise<void>;
  clearSession: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

const guestContext: UserContextType = {
  user: null, isLoading: false, usernameSession: { status: 'guest' },
  selectUsername: async () => {}, retrySession: () => {}, updateUserFromToken: () => {},
  updateUserProfile: () => {}, logout: async () => {}, clearSession: () => {},
};

export const GuestUserProvider = ({ children }: { children: ReactNode }) => (
  <UserContext.Provider value={guestContext}>{children}</UserContext.Provider>
);

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) throw new Error('useUser must be used within UserProvider');
  return context;
};

function beginAccount(id: string) {
  const previousScope = getCatalogScope();
  changeCatalogSession(id);
  if (previousScope === getCatalogScope()) return;
  void queryClient.cancelQueries();
  queryClient.clear();
}

export const UserProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [usernameSession, setUsernameSession] = useState<UsernameSessionState<UserProfile>>({ status: 'checking' });
  const [session] = useState(() => new UsernameSession<UserProfile>({
    token: () => TokenManager.getAccessToken(),
    clearToken: () => TokenManager.clearTokens(),
    refresh: () => tryRefreshAccessToken(API_BASE_URL),
    profile: async () => (await getProfile()).data,
    select: selectUsername,
    beginAccount,
  }, setUsernameSession));
  const user = useMemo<AppUser | null>(() => {
    if (usernameSession.status !== 'ready') return null;
    const { token, profile } = usernameSession;
    return {
      id: usernameSession.accountId, email: profile.email || getUserEmail(token),
      roles: getUserRoles(token), emailConfirmed: isEmailVerified(token),
      userName: profile.userName, address: profile.address, avatarUrl: profile.avatarUrl,
    };
  }, [usernameSession]);
  const isLoading = usernameSession.status !== 'ready' && usernameSession.status !== 'guest';

  const updateUserFromToken = useCallback((token: string) => {
    localStorage.removeItem(LOGGED_OUT_KEY);
    // Invalidate old account work even when signing into the same account again.
    changeCatalogSession(getUserId(token), true);
    void queryClient.cancelQueries();
    queryClient.clear();
    void session.signIn(token);
  }, [session]);

  const updateUserProfile = useCallback(() => {
    // Re-read the current authenticated profile instead of adopting caller-provided identity.
    const token = TokenManager.getAccessToken();
    if (token) void session.signIn(token);
  }, [session]);

  const clearSession = useCallback(() => {
    session.clear();
    localStorage.setItem(LOGGED_OUT_KEY, '1');
    TokenManager.clearTokens();
    changeCatalogSession(null, true);
    sessionStorage.removeItem('coffeepeek.favoriteIntent');
    void queryClient.cancelQueries();
    queryClient.clear();
  }, [session]);

  const logout = useCallback(async () => {
    session.cancel();
    setUsernameSession({ status: 'checking' });
    changeCatalogSession(null, true);
    const logoutScope = getCatalogScope();
    sessionStorage.removeItem('coffeepeek.favoriteIntent');
    void queryClient.cancelQueries();
    queryClient.clear();
    try { await apiLogout(); }
    catch { /* Local logout remains available when the server cannot be reached. */ }
    finally { if (logoutScope === getCatalogScope()) clearSession(); }
  }, [clearSession, session]);

  const retrySession = useCallback(() => {
    void session.restore(localStorage.getItem(LOGGED_OUT_KEY) === '1');
  }, [session]);
  const completeUsername = useCallback((username: string) => session.select(username), [session]);

  useEffect(() => {
    if (localStorage.getItem(LOGGED_OUT_KEY) === '1') TokenManager.clearTokens();
    retrySession();
    return () => session.cancel();
  }, [session, retrySession]);

  return (
    <UserContext.Provider value={{
      user, isLoading, usernameSession, selectUsername: completeUsername, retrySession,
      updateUserFromToken, updateUserProfile, logout, clearSession,
    }}>
      {children}
    </UserContext.Provider>
  );
};
