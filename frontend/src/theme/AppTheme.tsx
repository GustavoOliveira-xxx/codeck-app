import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatedBackground, type BgPulse } from '../design-lab-v2/backgrounds/Backgrounds';
import { motionReduced, onFx } from '../lib/fx';

/**
 * Aplica o tema aprovado na raiz: escuro, movimento completo ou reduzido e o estado apertado dos botões pelo teclado
 * (Espaço e Enter), igual ao toque e ao mouse.
 */
export function useAppTheme(reducedPref?: boolean) {
  const reduced = motionReduced(reducedPref);
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = 'dark';
    html.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) (e.target as HTMLElement)?.closest?.('.btn')?.classList.add('is-down'); };
    const up = () => document.querySelectorAll('.btn.is-down').forEach((b) => b.classList.remove('is-down'));
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', up); };
  }, []);
  return reduced;
}

const CALM = /^\/(aulas|praticar|diagnostico|laboratorio)/;

/** Fundo "chuva de código" suave, que se acalma durante a aula e reage a acerto, erro e comemoração. */
export function AppBackground({ reduced }: { reduced: boolean }) {
  const loc = useLocation();
  const [pulse, setPulse] = useState<BgPulse | undefined>();
  useEffect(() => onFx((e) => setPulse({ kind: e.kind, n: e.n } as BgPulse)), []);
  return <AnimatedBackground kind="codigo" intensity="suave" calm={CALM.test(loc.pathname)} pulse={pulse} reduced={reduced} className="app-bg" />;
}
