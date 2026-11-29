import type { Lang } from '../i18n';

/** Texto localizado {"pt-BR","en"} ou string neutra. Fallback explícito para pt-BR quando falta o idioma. */
export type LocText = string | Partial<Record<Lang, string>> | undefined | null;

export function pick(t: LocText, lang: Lang): string {
  if (t === undefined || t === null) return '';
  if (typeof t === 'string') return t;
  return t[lang] ?? t['pt-BR'] ?? t['en'] ?? '';
}

export function isFallback(t: LocText, lang: Lang): boolean {
  return !!t && typeof t === 'object' && !t[lang];
}
