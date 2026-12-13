import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react';
import type { User, AuthContextType } from '../types';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Serialize cookie rotation across tabs. The next tab checks /me again
// using the winner's cookies before attempting another refresh.
async function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return work();
  return await navigator.locks.request('avatares:session', work);
}

async function readSession(): Promise<User | null> {
  let response = await fetch('/api/auth/me');
  if (response.status === 401) {
    const rotation = await fetch('/api/auth/refresh', { method: 'POST' });
    if (rotation.status === 401 && navigator.locks) return null;
    if (!rotation.ok && rotation.status !== 401)
      throw new Error('Session refresh failed.');
    // Without Web Locks a sibling tab may have rotated the cookies first.
    response = await fetch('/api/auth/me');
  }
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Session check failed.');
  return (await response.json()).data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [options, setOptions] = useState<AuthContextType['options']>(null);
  const [loading, setLoading] = useState(true);
  const refreshInFlight = useRef<Promise<User | null> | null>(null);

  const refreshSession = useCallback(() => {
    if (!refreshInFlight.current) {
      refreshInFlight.current = withSessionLock(readSession).finally(() => {
        refreshInFlight.current = null;
      });
    }
    return refreshInFlight.current;
  }, []);

  const apiFetch = useCallback<AuthContextType['apiFetch']>(
    async (input, init = {}) => {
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
      if (!refreshed || refreshed.id !== user?.id) {
        setUser(null);
        return response;
      }

      response = await fetch(input, request);
      if (response.status === 401) setUser(null);
      return response;
    },
    [refreshSession, user?.id]
  );

  const refresh = useCallback(async () => {
    try {
      const account = await refreshSession();
      setUser(account);
      return !!account;
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
    return false;
  }, [refreshSession]);

  useEffect(() => {
    fetch('/api/auth/options')
      .then((res) => (res.ok ? res.json() : null))
      .then(setOptions)
      .catch(() => setOptions(null));
    refresh();
  }, [refresh]);

  const login = async (username: string, password: string) => {
    try {
      return await withSessionLock(async () => {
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

        const account = await readSession();
        if (!account || account.username !== username)
          return {
            error:
              'Session unavailable. Check that cookies are enabled and use HTTPS or localhost.',
          };
        setUser(account);
        return {};
      });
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
      const result = await withSessionLock(() =>
        fetch('/api/auth/logout', { method: 'POST' })
      );
      if (!result.ok) throw new Error();
      setUser(null);
    } catch {
      throw new Error('Unable to log out. Check your connection and retry.');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        options,
        user,
        loading,
        login,
        loginWithGoogle,
        register,
        logout,
        refresh: async () => {
          await refresh();
        },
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
