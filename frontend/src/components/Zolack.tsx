import { useEffect, useState, type CSSProperties } from 'react';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/auth';
import { ZOLACK_GIFS, ZOLACK_SIZES, zolackSrc, type ZolackMove, type ZolackSize } from '../lib/zolack';

export type { ZolackMove, ZolackSize } from '../lib/zolack';

function useSystemReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

type Props = {
  move: ZolackMove;
  size?: ZolackSize;
  decorative?: boolean;
  persistent?: boolean;
  reserve?: boolean;
  className?: string;
};

export function Zolack({ move, size = 'md', decorative = false, persistent = false, reserve = false, className = '' }: Props) {
  const { t } = useI18n();
  const { me } = useAuth();
  const system = useSystemReducedMotion();
  const reduced = system || Boolean(me?.preferences?.reducedMotion);
  const [paused, setPaused] = useState(reduced);
  useEffect(() => setPaused(reduced), [reduced]);
  const g = ZOLACK_GIFS[move];
  const [mobile, desktop] = ZOLACK_SIZES[size];
  const style = { '--zw': `${mobile}px`, '--zwd': `${desktop}px`, '--zar': `${g.w} / ${g.h}` } as CSSProperties;
  const alt = decorative ? '' : t(`zolack.alt.${move}` as any);
  return (
    <div className={`zolack zolack-${size}${className ? ` ${className}` : ''}`} style={style} data-move={move}>
      {reserve ? <span className="zolack-frame" aria-hidden="true" /> : (
        <picture className="zolack-frame">
          {!paused && <source media="(prefers-reduced-motion: reduce)" srcSet={zolackSrc(move, true)} />}
          <img src={zolackSrc(move, paused)} alt={alt} width={g.w} height={g.h} decoding="async" />
        </picture>
      )}
      {persistent && !reduced && !reserve && (
        <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
          {paused ? t('zolack.play') : t('zolack.pause')}
        </button>
      )}
    </div>
  );
}
