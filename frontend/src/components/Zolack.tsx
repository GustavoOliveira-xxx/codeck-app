import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/auth';

export type ZolackMove = 'wave' | 'think' | 'celebrate' | 'idle' | 'heart';
const FILE: Record<ZolackMove, number> = { wave: 1, think: 2, celebrate: 3, idle: 4, heart: 5 };

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Mascote com espaço reservado (sem salto de layout), carregamento sob demanda, variante estática quando o sistema
 * ou a preferência pede movimento reduzido e botão para pausar movimento persistente.
 */
export function Zolack({ move, size = 120, decorative = false, persistent = false }: { move: ZolackMove; size?: number; decorative?: boolean; persistent?: boolean }) {
  const { t } = useI18n();
  const { me } = useAuth();
  const reduced = prefersReducedMotion() || Boolean(me?.preferences?.reducedMotion);
  const [paused, setPaused] = useState(reduced);
  useEffect(() => setPaused(reduced), [reduced]);
  const n = FILE[move];
  const src = paused ? `/zolack/zolack${n}-static.png` : `/zolack/zolack${n}.gif`;
  const alt = decorative ? '' : t(`zolack.alt.${move}` as any);
  return (
    <div className="zolack" style={{ minHeight: size + (persistent && !reduced ? 36 : 0) }}>
      <img src={src} alt={alt} width={size} height={size} loading="lazy" decoding="async" style={{ width: size, height: size }} />
      {persistent && !reduced && (
        <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
          {paused ? t('zolack.play') : t('zolack.pause')}
        </button>
      )}
    </div>
  );
}
