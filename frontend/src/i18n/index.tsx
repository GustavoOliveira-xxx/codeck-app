import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ptBR, type MessageKey } from './pt-BR';
import { en } from './en';

export type Lang = 'pt-BR' | 'en';
const catalogs: Record<Lang, Partial<Record<MessageKey, string>>> = { 'pt-BR': ptBR, en };

function initial(): Lang {
  try {
    const saved = localStorage.getItem('codeck.lang');
    if (saved === 'en' || saved === 'pt-BR') return saved;
  } catch { /* armazenamento indisponível */ }
  return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
}

/** Tradução com fallback explícito para pt-BR quando a chave falta no idioma escolhido. */
export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  let s = catalogs[lang][key] ?? ptBR[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: MessageKey, vars?: Record<string, string | number>) => string };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('codeck.lang', l); } catch { /* ignora */ }
    document.documentElement.lang = l;
  }, []);
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  document.documentElement.lang = lang;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const c = useContext(I18nContext);
  if (!c) throw new Error('I18nProvider ausente');
  return c;
}
export type { MessageKey };
