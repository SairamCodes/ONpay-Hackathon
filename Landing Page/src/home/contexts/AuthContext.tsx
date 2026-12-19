import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchAuthenticatedUser, logoutSession } from '../services/onpayApi';
import type { AuthUser } from '../types/onpay';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  refreshAuth: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const profile = await fetchAuthenticatedUser();
      setUser(profile);
      setError(null);
      return profile;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication error');
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAuthenticatedUser()
      .then((profile) => {
        if (active) {
          setUser(profile);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Authentication error');
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutSession();
    } finally {
      setUser(null);
      setError(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, error, setUser, refreshAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
