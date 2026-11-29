import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { discardAccount, openAccount } from './offline';
import { startSync } from './sync';
import { useI18n } from '../i18n';

export type Me = {
  authenticated: boolean; id?: string; email?: string; displayName?: string; roles?: string[]; emailVerified?: boolean;
  hasPassword?: boolean; consentRequired?: boolean; onboarded?: boolean; minor?: boolean;
  preferences?: { uiLocale: 'pt-BR' | 'en'; timezone: string; reducedMotion: boolean; [k: string]: any };
};

type Ctx = { me: Me | null; loading: boolean; refresh: () => Promise<Me | null>; setMe: (m: Me) => void; logout: () => Promise<void>; offlineAccount: string | null };
const AuthContext = createContext<Ctx | null>(null);

function lastAccount() { try { return localStorage.getItem('codeck.lastAccount'); } catch { return null; } }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineAccount, setOfflineAccount] = useState<string | null>(null);
  const { setLang, lang } = useI18n();

  const apply = useCallback((m: Me) => {
    setMeState(m);
    if (m.authenticated && m.id) {
      openAccount(m.id);
      startSync(m.id);
      try { localStorage.setItem('codeck.me', JSON.stringify(m)); } catch { /* ignora */ }
      if (m.preferences?.uiLocale && m.preferences.uiLocale !== lang) setLang(m.preferences.uiLocale);
    } else {
      startSync(null);
    }
  }, [lang, setLang]);

  const refresh = useCallback(async () => {
    try {
      const m = await api<Me>('/api/auth/me');
      apply(m);
      setOfflineAccount(null);
      return m;
    } catch {
      // Offline: reabre a última conta deste dispositivo para estudar o conteúdo já armazenado.
      const acc = lastAccount();
      let cached: Me | null = null;
      try { cached = JSON.parse(localStorage.getItem('codeck.me') || 'null'); } catch { cached = null; }
      if (acc && cached?.id === acc) { setMeState(cached); openAccount(acc); startSync(acc); setOfflineAccount(acc); return cached; }
      setMeState({ authenticated: false });
      return null;
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => { refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const logout = useCallback(async () => {
    const id = me?.id;
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* sessão já encerrada */ }
    if (id) await discardAccount(id);
    try { localStorage.removeItem('codeck.me'); localStorage.removeItem('codeck.lastAccount'); sessionStorage.clear(); } catch { /* ignora */ }
    startSync(null);
    setMeState({ authenticated: false });
  }, [me]);

  return <AuthContext.Provider value={{ me, loading, refresh, setMe: apply, logout, offlineAccount }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('AuthProvider ausente');
  return c;
}

export const hasRole = (me: Me | null, ...roles: string[]) => !!me?.roles?.some((r) => roles.includes(r));
