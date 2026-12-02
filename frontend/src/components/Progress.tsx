import { useEffect, useState, type CSSProperties } from 'react';
import { motionReduced } from '../lib/fx';

export function RetroProgress({ value, total, label, cells = 12 }: { value: number; total: number; label: string; cells?: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  const on = total ? Math.round((value / total) * cells) : 0;
  return (
    <div className="retro" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label={label}>
      <span aria-hidden="true">
        [{Array.from({ length: cells }, (_, i) => <span key={i} className={i < on ? 'on' : ''} style={{ '--i': i } as CSSProperties}>{i < on ? '#' : '.'}</span>)}] {pct}%
      </span>
    </div>
  );
}

export function CountUp({ to, ms = 700 }: { to: number; ms?: number }) {
  const [v, setV] = useState(() => (motionReduced() ? to : 0));
  useEffect(() => {
    if (motionReduced()) { setV(to); return; }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{v}</>;
}
