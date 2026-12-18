import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_API_URL,
  api,
  clearStoredSession,
  loadStoredSession,
  persistSession,
  setOnUnauthorized,
  updateServerUrl,
} from '../lib/api';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'manager' | 'staff' | 'customer' | string;
  status?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  apiUrl: string;
  isLoading: boolean;
  codeLogin: (code: string) => Promise<void>;
  emailLogin: (email: string, password: string) => Promise<void>;
  changeServerUrl: (url: string) => Promise<string>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ALLOWED_ROLES = ['admin', 'manager'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [apiUrl, setApiUrl] = useState<string>(DEFAULT_API_URL);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setOnUnauthorized(async () => {
      await clearStoredSession();
      setToken(null);
      setUser(null);
    });

    (async () => {
      try {
        const stored = await loadStoredSession();
        setApiUrl(stored.apiUrl);
        if (stored.token) {
          setToken(stored.token);
          if (stored.userJson) {
            try {
              const parsed = JSON.parse(stored.userJson);
              if (ALLOWED_ROLES.includes(parsed?.role)) {
                setUser(parsed);
              }
            } catch {}
          }
          try {
            const res = await api.get('/api/user');
            const freshUser = res.data?.user;
            if (freshUser && ALLOWED_ROLES.includes(freshUser.role)) {
              setUser(freshUser);
              await persistSession(stored.token, freshUser);
            } else {
              await clearStoredSession();
              setToken(null);
              setUser(null);
            }
          } catch (err: any) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
              await clearStoredSession();
              setToken(null);
              setUser(null);
            }
          }
        }
      } finally {
        setIsLoading(false);
      }
    })();

    return () => setOnUnauthorized(null);
  }, []);

  const codeLogin = async (code: string) => {
    const trimmed = code.trim();
    const res = await api.post('/api/auth/code-login', { code: trimmed });
    const nextToken = res.data?.token;
    const nextUser = res.data?.user;

    if (!nextToken || !nextUser) {
      throw new Error('Authentication failed.');
    }
    if (!ALLOWED_ROLES.includes(nextUser.role)) {
      throw new Error('Access denied. This app is strictly for Admin and Manager accounts.');
    }

    await persistSession(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
  };

  const emailLogin = async (email: string, password: string) => {
    const res = await api.post('/api/login', { email: email.trim(), password });
    const nextToken = res.data?.token;
    const nextUser = res.data?.user;

    if (!nextToken || !nextUser) {
      throw new Error('Authentication failed.');
    }
    if (!ALLOWED_ROLES.includes(nextUser.role)) {
      throw new Error('Access denied. Only Admin and Manager accounts can access this app.');
    }

    await persistSession(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
  };

  const changeServerUrl = async (url: string) => {
    const normalized = await updateServerUrl(url);
    setApiUrl(normalized);
    return normalized;
  };

  const logout = async () => {
    try {
      await api.post('/api/logout');
    } catch {
      // Ignore network errors while logging out cleanly
    } finally {
      await clearStoredSession();
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        apiUrl,
        isLoading,
        codeLogin,
        emailLogin,
        changeServerUrl,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
