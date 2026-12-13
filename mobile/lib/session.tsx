import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ApiError, apiBaseUrl, requestApi, responseData } from './api';

export type MobileRole = 'admin' | 'editor' | 'volunteer';

export type MobileUser = {
  id: string;
  name: string;
  email: string;
  role: MobileRole;
  capabilities: string[];
  avatarUrl?: string | null;
};

type SessionBundle = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  sessionExpiresAt: string;
  user: MobileUser;
};

type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

type SessionContextValue = {
  status: SessionStatus;
  user: MobileUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (profile: MobileUser) => void;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
};

const REFRESH_TOKEN_KEY = 'lahit.mobile.refresh-token.v1';
const AUTH_REQUEST_TIMEOUT_MS = 10000;
const SessionContext = createContext<SessionContextValue | null>(null);
let webRefreshToken: string | null = null;

function getRefreshToken() {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') {
        webRefreshToken = window.sessionStorage.getItem(REFRESH_TOKEN_KEY) || webRefreshToken;
      }
    } catch {
      // Keep the in-memory session usable when browser storage is unavailable.
    }
    return Promise.resolve(webRefreshToken);
  }
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

function saveRefreshToken(token: string) {
  if (Platform.OS === 'web') {
    webRefreshToken = token;
    try {
      if (typeof window !== 'undefined') window.sessionStorage.setItem(REFRESH_TOKEN_KEY, token);
    } catch {
      // Keep the in-memory session usable when browser storage is unavailable.
    }
    return Promise.resolve();
  }
  return SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

function deleteRefreshToken() {
  if (Platform.OS === 'web') {
    webRefreshToken = null;
    try {
      if (typeof window !== 'undefined') window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // The in-memory token is still cleared when browser storage is unavailable.
    }
    return Promise.resolve();
  }
  return SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

async function requestWithRefreshToken<T>(path: 'auth/refresh' | 'auth/logout', refreshToken: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);
  try {
    const response = await requestApi(path, {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
      signal: controller.signal,
    });
    return await responseData<T>(response);
  } finally {
    clearTimeout(timeout);
  }
}

export function SessionProvider({ children }: React.PropsWithChildren) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<MobileUser | null>(null);
  const sessionRef = useRef<SessionBundle | null>(null);
  const refreshPromiseRef = useRef<Promise<SessionBundle | null> | null>(null);
  const logoutPromiseRef = useRef<Promise<void> | null>(null);

  const saveSession = useCallback(async (next: SessionBundle) => {
    await saveRefreshToken(next.refreshToken);
    sessionRef.current = next;
    setUser(next.user);
    setStatus('signedIn');
  }, []);

  const clearSession = useCallback(async (removeRefreshToken = true) => {
    if (removeRefreshToken) await deleteRefreshToken().catch(() => {});
    sessionRef.current = null;
    setUser(null);
    setStatus('signedOut');
  }, []);

  const refreshFromStorage = useCallback(async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      await clearSession(false);
      return null;
    }
    if (!apiBaseUrl) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to connect to LAHIT.');

    try {
      const next = await requestWithRefreshToken<SessionBundle>('auth/refresh', refreshToken);
      await saveSession(next);
      return next;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await clearSession();
      throw error;
    }
  }, [clearSession, saveSession]);

  const refreshSession = useCallback(() => {
    if (logoutPromiseRef.current) return Promise.resolve(null);
    if (refreshPromiseRef.current) return refreshPromiseRef.current;
    const pending = refreshFromStorage();
    refreshPromiseRef.current = pending;
    pending.finally(() => {
      if (refreshPromiseRef.current === pending) refreshPromiseRef.current = null;
    }).catch(() => {});
    return pending;
  }, [refreshFromStorage]);

  useEffect(() => {
    let active = true;
    refreshSession()
      .catch(() => {
        if (active) setStatus('signedOut');
      })
      .finally(() => {
        if (active && !sessionRef.current) setStatus('signedOut');
      });
    return () => { active = false; };
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    if (logoutPromiseRef.current) await logoutPromiseRef.current;
    const response = await requestApi('auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const next = await responseData<SessionBundle>(response);
    await saveSession(next);
  }, [saveSession]);

  const logout = useCallback(() => {
    if (logoutPromiseRef.current) return logoutPromiseRef.current;

    const pending = (async () => {
      // Rotation may already be in progress. Revoke the latest token it stored.
      await refreshPromiseRef.current?.catch(() => {});
      const refreshToken = sessionRef.current?.refreshToken ?? await getRefreshToken().catch(() => null);
      await clearSession();
      if (!refreshToken) return;
      try {
        await requestWithRefreshToken('auth/logout', refreshToken);
      } catch {
        // Clear the device session even if the device is offline.
      }
    })();
    logoutPromiseRef.current = pending;
    pending.finally(() => {
      if (logoutPromiseRef.current === pending) logoutPromiseRef.current = null;
    }).catch(() => {});
    return pending;
  }, [clearSession]);

  const apiFetch = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    let current = sessionRef.current;
    if (!current) current = await refreshSession();
    if (!current || logoutPromiseRef.current) throw new Error('Your session has expired. Sign in again.');

    const send = (accessToken: string) => {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${accessToken}`);
      return requestApi(path, { ...init, headers });
    };

    let response = await send(current.accessToken);
    if (response.status === 401) {
      current = await refreshSession();
      if (!current || logoutPromiseRef.current) throw new Error('Your session has expired. Sign in again.');
      response = await send(current.accessToken);
    }
    return responseData<T>(response);
  }, [refreshSession]);

  const updateProfile = useCallback((profile: MobileUser) => {
    const current = sessionRef.current;
    if (!current || profile.id !== current.user.id) return;
    sessionRef.current = { ...current, user: profile };
    setUser(profile);
  }, []);

  const value = useMemo(() => ({ status, user, login, logout, apiFetch, updateProfile }), [status, user, login, logout, apiFetch, updateProfile]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used within SessionProvider.');
  return context;
}
