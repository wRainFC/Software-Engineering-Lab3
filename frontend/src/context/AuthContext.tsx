import {createContext, useCallback, useContext, useEffect, useState, type ReactNode} from 'react';
import {api, ApiError, setUnauthorizedHandler} from '../lib/api';
import {navigate, ROLE_MENUS} from '../lib/router';
import type {Actor} from '../types/api';

interface AuthContextValue {
  actor: Actor | null;
  loading: boolean;
  sessionEpoch: number;
  login: (account: string, password: string) => Promise<Actor>;
  registerAndLogin: (account: string, password: string) => Promise<Actor>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({children}: {children: ReactNode}) {
  const [actor, setActor] = useState<Actor | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionEpoch, setSessionEpoch] = useState(0);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setActor(null);
      setSessionEpoch((e) => e + 1);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    api<Actor>('/me', 'GET', undefined, {suppressAuthEvent: true})
      .then((me) => {
        if (active) setActor(me);
      })
      .catch((err) => {
        if (active && !(err instanceof ApiError && err.status === 401)) {
          // Network or server fault on boot; keep login screen visible.
          console.error(err);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (account: string, password: string) => {
    const me = await api<Actor>('/auth/login', 'POST', {account, password}, {suppressAuthEvent: true});
    setActor(me);
    setSessionEpoch((e) => e + 1);
    navigate(ROLE_MENUS[me.role][0].view);
    return me;
  }, []);

  const registerAndLogin = useCallback(
    async (account: string, password: string) => {
      await api('/auth/register', 'POST', {account, password}, {suppressAuthEvent: true});
      return login(account, password);
    },
    [login],
  );

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', 'POST');
    } catch {
      // Session may already be expired.
    }
    setActor(null);
    setSessionEpoch((e) => e + 1);
    window.location.hash = '';
  }, []);

  return (
    <AuthContext.Provider value={{actor, loading, sessionEpoch, login, registerAndLogin, logout}}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
