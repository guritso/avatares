import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import type { User, AuthContextType } from '../types';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshInFlight = useRef<Promise<boolean> | null>(null);

  const refreshSession = async (): Promise<boolean> => {
    if (!refreshInFlight.current) {
      refreshInFlight.current = (async () => {
        try {
          const res = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include',
          });
          return res.ok;
        } catch {
          return false;
        } finally {
          refreshInFlight.current = null;
        }
      })();
    }

    return refreshInFlight.current;
  };

  const apiFetch: AuthContextType['apiFetch'] = async (input, init = {}) => {
    const request = {
      ...init,
      credentials: 'include' as RequestCredentials,
    };

    let response = await fetch(input, request);
    if (response.status !== 401) {
      return response;
    }

    if (typeof input === 'string' && input.includes('/api/auth/refresh')) {
      return response;
    }

    const refreshed = await refreshSession();
    if (!refreshed) {
      setUser(null);
      return response;
    }

    response = await fetch(input, request);
    return response;
  };

  const refresh = async () => {
    try {
      const res = await apiFetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const login = async (username: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        return { error: data.message || 'Login failed' };
      }

      await refresh();
      return {};
    } catch {
      return { error: 'Network error' };
    }
  };

  const register = async (
    username: string,
    email: string,
    password: string
  ) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        return { error: data.message || 'Registration failed' };
      }

      return {};
    } catch {
      return { error: 'Network error' };
    }
  };

  const loginWithGoogle = () => {
    window.location.assign('/api/auth/google');
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        loginWithGoogle,
        register,
        logout,
        refresh,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
