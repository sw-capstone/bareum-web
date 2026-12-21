import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from '../types';
import { userSchema } from '../services/contracts';
import { env } from '../config/env';
import { authApi } from '../services/authApi';
import { clearAnalysisSession } from '../features/account/recentAnalysis';
import { SessionContext } from './session';
import { endedSessionEmail, notifyOtherTabsOfSessionEnd } from './sessionSync';
import { clearAccessToken } from '../services/httpClient';
export function SessionProvider({ children }: { children: ReactNode }) {
  const liveAuth = env.hasApiCapability('auth-session');
  const [user, setUser] = useState<User | null>(() => {
    if (liveAuth) return null;
    try {
      const saved = sessionStorage.getItem('bareum:user');
      if (!saved) return null;
      const parsed: unknown = JSON.parse(saved);
      const result = userSchema.safeParse(parsed);
      if (result.success) return result.data;
      sessionStorage.removeItem('bareum:user');
      return null;
    } catch {
      sessionStorage.removeItem('bareum:user');
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(liveAuth);
  const currentUser = useRef(user);
  useEffect(() => {
    currentUser.current = user;
  }, [user]);
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      const endedEmail = endedSessionEmail(event);
      if (!endedEmail || endedEmail !== currentUser.current?.email.toLowerCase()) return;
      clearAccessToken();
      clearAnalysisSession();
      sessionStorage.removeItem('bareum:user');
      setUser(null);
      window.dispatchEvent(new Event('bareum:session-expired'));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);
  useEffect(() => {
    if (!liveAuth) return;
    let active = true;
    authApi
      .restoreSession()
      .then((restored) => {
        if (active) setUser(restored);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    const expire = () => {
      clearAnalysisSession();
      setUser(null);
    };
    window.addEventListener('bareum:session-expired', expire);
    return () => {
      active = false;
      window.removeEventListener('bareum:session-expired', expire);
    };
  }, [liveAuth]);
  const value = useMemo(
    () => ({
      user,
      isLoading,
      login: (next: User) => {
        if (!liveAuth) sessionStorage.setItem('bareum:user', JSON.stringify(next));
        setUser(next);
      },
      logout: () => {
        if (user) notifyOtherTabsOfSessionEnd(user.email);
        sessionStorage.removeItem('bareum:user');
        setUser(null);
      },
    }),
    [isLoading, liveAuth, user],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
