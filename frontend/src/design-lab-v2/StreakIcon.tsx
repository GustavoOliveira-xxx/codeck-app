import { useId } from 'react';

/**
 * Ícone próprio da ofensiva do CodeCK: uma chama com o prompt de terminal (">_") recortado. A silhueta é cheia para
 * continuar legível a 16 px; os estados mudam de forma (cheio, vazado, dentro do escudo, com raios), não só de cor,
 * para serem distinguíveis em preto e branco.
 */
export type StreakState = 'active' | 'pending' | 'frozen' | 'off' | 'milestone';

const FLAME = 'M12 1.8c1.2 3 6.9 6.1 6.9 12.5 0 4.4-3.1 7.9-6.9 7.9s-6.9-3.5-6.9-7.9c0-3.3 1.8-5.4 3.2-7.2.3 1.9 1.2 3.1 2.4 3.7-.2-3.5.3-6.6 1.3-9z';
const PROMPT = 'M9.1 13.3l2.8 2.5-2.8 2.5M13.2 18.3h2.6';
const SHIELD = 'M12 1.5l9 3.4v6.4c0 5.6-3.8 9.9-9 11.2-5.2-1.3-9-5.6-9-11.2V4.9z';

export function StreakIcon({ state = 'active', size = 24, className = '' }: { state?: StreakState; size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const filled = state === 'active' || state === 'milestone';
  return (
    <svg className={`streak-icon si-${state} ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--si-top, #ffd45c)" />
          <stop offset="1" stopColor="var(--si-bottom, #f0861a)" />
        </linearGradient>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="#fff" />
          <path d={PROMPT} fill="none" stroke="#000" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
      </defs>
      {state === 'milestone' && (
        <g stroke="var(--si-ray, #ffd45c)" strokeWidth="1.8" strokeLinecap="round">
          <path d="M3 4.5l1.6 1.4M21 4.5l-1.6 1.4M1.6 12h1.9M20.5 12h1.9" />
        </g>
      )}
      {filled && <path d={FLAME} fill={`url(#g${id})`} mask={`url(#m${id})`} transform={state === 'milestone' ? 'translate(12 12) scale(.84) translate(-12 -11)' : undefined} />}
      {state === 'pending' && (
        <g fill="none" stroke="var(--si-line, #f2b53a)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d={FLAME} strokeDasharray="3.2 2.4" />
          <path d={PROMPT} />
        </g>
      )}
      {state === 'frozen' && (
        <g>
          <path d={SHIELD} fill="none" stroke="var(--si-ice, #9cc2ff)" strokeWidth="1.7" strokeLinejoin="round" />
          <path d={FLAME} fill="var(--si-ice, #9cc2ff)" mask={`url(#m${id})`} transform="translate(12 12) scale(.62) translate(-12 -12)" />
        </g>
      )}
      {state === 'off' && (
        <g fill="none" stroke="var(--si-off, #8a809c)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={FLAME} />
          <path d="M5 19L19 5" />
        </g>
      )}
    </svg>
  );
}

/** Ícone de proteção (o que a V1 chama de proteção de ofensiva): escudo com a chama em miniatura. */
export function FreezeIcon({ size = 20, used = false }: { size?: number; used?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={`freeze-icon${used ? ' is-used' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <mask id={`f${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="#fff" />
          <path d={FLAME} fill="#000" transform="translate(12 12.4) scale(.5) translate(-12 -12)" />
        </mask>
      </defs>
      {used
        ? <path d={SHIELD} fill="none" stroke="currentColor" strokeWidth="1.7" strokeDasharray="3 2.4" strokeLinejoin="round" />
        : <path d={SHIELD} fill="var(--si-ice, #9cc2ff)" mask={`url(#f${id})`} />}
    </svg>
  );
}
