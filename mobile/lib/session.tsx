import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ApiError, apiBaseUrl, requestApi, responseData } from './api';
import { ReadCache } from './read-cache';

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
  readCache: ReadCache;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (profile: MobileUser) => void;
  refreshProfile: () => Promise<void>;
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
  const [readCache] = useState(() => new ReadCache());
  const accessVersion = useRef(0);
  const sessionRef = useRef<SessionBundle | null>(null);
  const refreshPromiseRef = useRef<Promise<SessionBundle | null> | null>(null);
  const logoutPromiseRef = useRef<Promise<void> | null>(null);

  const saveSession = useCallback(async (next: SessionBundle) => {
    await saveRefreshToken(next.refreshToken);
    const previous = sessionRef.current?.user;
    if (previous?.id !== next.user.id || previous.role !== next.user.role ||
      previous.capabilities.join() !== next.user.capabilities.join()) {
      readCache.clear();
      accessVersion.current += 1;
    }
    sessionRef.current = next;
    setUser(next.user);
    setStatus('signedIn');
  }, [readCache]);

  const clearSession = useCallback(async (removeRefreshToken = true) => {
    accessVersion.current += 1;
    readCache.clear();
    sessionRef.current = null;
    if (removeRefreshToken) await deleteRefreshToken().catch(() => {});
    setUser(null);
    setStatus('signedOut');
  }, [readCache]);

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

    const version = accessVersion.current;
    const ensureCurrent = () => {
      if (accessVersion.current !== version || logoutPromiseRef.current) {
        throw new ApiError('Your access changed. Open this screen again.', 401);
      }
    };
    const send = (accessToken: string) => {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${accessToken}`);
      return requestApi(path, { ...init, headers });
    };

    let response = await send(current.accessToken);
    ensureCurrent();
    if (response.status === 401) {
      current = await refreshSession();
      ensureCurrent();
      if (!current || logoutPromiseRef.current) throw new Error('Your session has expired. Sign in again.');
      response = await send(current.accessToken);
    }
    const resource = path.split(/[/?]/, 1)[0];
    if (response.status === 401 || response.status === 403) readCache.invalidate(resource);
    if (response.status === 404) readCache.invalidate(path);
    const result = await responseData<T>(response);
    ensureCurrent();
    if (init.method && init.method.toUpperCase() !== 'GET') readCache.invalidate(resource);
    return result;
  }, [readCache, refreshSession]);

  const updateProfile = useCallback((profile: MobileUser) => {
    const current = sessionRef.current;
    if (!current || profile.id !== current.user.id) return;
    if (current.user.role !== profile.role || current.user.capabilities.join() !== profile.capabilities.join()) {
      readCache.clear();
      accessVersion.current += 1;
    }
    sessionRef.current = { ...current, user: profile };
    setUser(profile);
  }, [readCache]);

  const refreshProfile = useCallback(async () => {
    const previous = sessionRef.current?.user;
    if (!previous) return;
    const { data } = await readCache.load('me', 60000, () => apiFetch<{ data: MobileUser }>('me'));
    if (sessionRef.current?.user === previous) updateProfile(data);
  }, [apiFetch, readCache, updateProfile]);

  const value = useMemo(
    () => ({ status, user, readCache, login, logout, apiFetch, updateProfile, refreshProfile }),
    [status, user, readCache, login, logout, apiFetch, updateProfile, refreshProfile],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used within SessionProvider.');
  return context;
}
