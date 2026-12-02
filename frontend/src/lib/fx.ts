export type FxKind = 'press' | 'select' | 'correct' | 'wrong' | 'hint' | 'celebrate' | 'streak';
const target = typeof window !== 'undefined' ? new EventTarget() : null;
let n = 0;

export function emitFx(kind: FxKind) {
  n++;
  target?.dispatchEvent(new CustomEvent('fx', { detail: { kind, n } }));
}

export function onFx(cb: (e: { kind: FxKind; n: number }) => void) {
  const h = (e: Event) => cb((e as CustomEvent).detail);
  target?.addEventListener('fx', h);
  return () => target?.removeEventListener('fx', h);
}

export function motionReduced(pref?: boolean) {
  return !!pref || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
