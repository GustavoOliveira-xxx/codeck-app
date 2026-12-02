import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatedBackground, type BgPulse } from '../design-lab-v2/backgrounds/Backgrounds';
import { motionReduced, onFx } from '../lib/fx';

export function useAppTheme(reducedPref?: boolean) {
  const reduced = motionReduced(reducedPref);
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = 'dark';
    html.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced]);
  useEffect(() => {
    const press = (el: Element | null | undefined) => { if (!el) return; el.classList.remove('is-release'); el.classList.add('is-down'); };
    const release = () => document.querySelectorAll('.btn.is-down').forEach((b) => {
      b.classList.remove('is-down');
      b.classList.add('is-release');
      b.addEventListener('animationend', () => b.classList.remove('is-release'), { once: true });
    });
    const keyDown = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press((e.target as HTMLElement)?.closest?.('.btn')); };
    const pointerDown = (e: PointerEvent) => { if (e.button === 0) press((e.target as HTMLElement)?.closest?.('.btn:not(:disabled)')); };
    const events: [string, EventListener][] = [['keydown', keyDown as EventListener], ['keyup', release], ['pointerdown', pointerDown as EventListener], ['pointerup', release], ['pointercancel', release], ['blur', release]];
    events.forEach(([k, f]) => window.addEventListener(k, f));
    return () => events.forEach(([k, f]) => window.removeEventListener(k, f));
  }, []);
  return reduced;
}

const CALM = /^\/(aulas|praticar|diagnostico|laboratorio)/;

export function AppBackground({ reduced }: { reduced: boolean }) {
  const loc = useLocation();
  const [pulse, setPulse] = useState<BgPulse | undefined>();
  useEffect(() => onFx((e) => setPulse({ kind: e.kind, n: e.n } as BgPulse)), []);
  return <AnimatedBackground kind="galaxia" intensity="medio" calm={CALM.test(loc.pathname)} pulse={pulse} reduced={reduced} className="app-bg" />;
}
