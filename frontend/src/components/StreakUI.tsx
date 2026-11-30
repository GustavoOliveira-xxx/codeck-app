import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { FreezeIcon, StreakIcon, type StreakState } from '../design-lab-v2/StreakIcon';
import { history, type Streak as CalcStreak } from '../design-lab-v2/streak';
import { Icon } from './Icon';

export { FreezeIcon, StreakIcon };
export type ApiStreak = { current: number; best: number; freezes: number; studiedToday: boolean; protectedDays: string[]; today: string; recentDays?: string[] };

export function streakState(s?: ApiStreak | null): StreakState {
  if (!s || s.current === 0) return s?.studiedToday ? 'active' : 'off';
  return s.studiedToday ? 'active' : 'pending';
}

/** Número que troca com rolagem vertical quando muda. */
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [prev, setPrev] = useState<number | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => { if (value !== shown) { setPrev(shown); setShown(value); setN((x) => x + 1); } }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="roll">
      {prev !== null && <span key={`o${n}`} className="roll-old" aria-hidden="true">{prev}</span>}
      <span key={`n${n}`} className={n ? 'roll-new' : ''}>{shown}</span>
    </span>
  );
}

/** Faíscas da chama (comemoração do contador). */
export function Sparks({ count = 12, spread = 0.5 }: { count?: number; spread?: number }) {
  return (
    <span className="burst" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        const d = (70 + ((i * 37) % 60)) * spread;
        return <i key={i} className={`burst-p t${i % 3}`} style={{ '--x': `${Math.cos(a) * d}px`, '--y': `${Math.sin(a) * d - 10}px`, '--r': `${(i * 47) % 360}deg`, animationDelay: `${(i % 5) * 18}ms` } as React.CSSProperties} />;
      })}
    </span>
  );
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Painel da ofensiva: histórico das últimas semanas, recorde e proteções. */
export function StreakPanel({ streak, open, onClose }: { streak: ApiStreak; open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const hid = useId();
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => opener?.focus?.();
  }, [open]);
  if (!open) return null;
  const studied = new Set(streak.recentDays || []);
  if (streak.studiedToday) studied.add(streak.today);
  const calc: CalcStreak = { current: streak.current, best: streak.best, freezes: streak.freezes, studiedToday: streak.studiedToday, protectedDays: streak.protectedDays || [], today: streak.today };
  const days = history(studied, calc, 5);
  const label: Record<string, string> = {
    studied: t('streak.dayStudied'), protected: t('streak.dayProtected'), missed: t('streak.dayMissed'), 'today-pending': t('streak.todayPending'), 'today-done': t('streak.todayDone'), future: '', before: t('streak.dayBefore'),
  };
  const days2 = (n: number) => (n === 1 ? t('stats.day', { n }) : t('stats.days', { n }));
  return createPortal(
    <div className="sp-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sp" role="dialog" aria-modal="true" aria-labelledby={hid} tabIndex={-1} ref={ref} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
        <header className="sp-head">
          <StreakIcon state={streakState(streak)} size={56} />
          <div>
            <h2 id={hid}>{streak.current === 1 ? t('streak.inARowOne') : t('streak.inARow', { n: streak.current })}</h2>
            <p>{streak.studiedToday ? t('streak.todayDone') : t('streak.todayPending')}</p>
          </div>
          <button type="button" className="sp-close" onClick={onClose} aria-label={t('common.close')}><Icon name="cross" size={20} /></button>
        </header>
        <dl className="sp-stats">
          <div><dt>{t('stats.best')}</dt><dd>{days2(Math.max(streak.best, streak.current))}</dd></div>
          <div><dt>{t('stats.freezes')}</dt><dd>{Array.from({ length: 2 }, (_, i) => <FreezeIcon key={i} size={20} used={i >= streak.freezes} />)} <span>{streak.freezes}/2</span></dd></div>
          <div><dt>{t('streak.studiedDays')}</dt><dd>{studied.size}</dd></div>
        </dl>
        <h3 className="sp-h3">{t('streak.last5')}</h3>
        <div className="sp-cal" role="list" aria-label={t('streak.last5')}>
          {(lang === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']).map((d, i) => <span key={i} className="sp-dow" aria-hidden="true">{d}</span>)}
          {days.map((d) => {
            const day = Number(d.iso.slice(8));
            const m = Number(d.iso.slice(5, 7)) - 1;
            const name = d.state === 'future' ? '' : `${lang === 'en' ? `${MONTHS_EN[m]} ${day}` : `${day} de ${MONTHS[m]}`}: ${label[d.state]}`;
            return (
              <span key={d.iso} role={d.state === 'future' ? 'presentation' : 'listitem'} className={`sp-day d-${d.state}`} aria-label={name || undefined} title={name || undefined}>
                {d.state === 'studied' || d.state === 'today-done' ? <StreakIcon state="active" size={18} />
                  : d.state === 'protected' ? <FreezeIcon size={18} />
                  : d.state === 'today-pending' ? <StreakIcon state="pending" size={18} />
                  : <span aria-hidden="true">{d.state === 'future' ? '' : day}</span>}
              </span>
            );
          })}
        </div>
        <p className="sp-legend"><StreakIcon state="active" size={14} /> {t('streak.dayStudied')} <FreezeIcon size={14} /> {t('streak.dayProtected')} <StreakIcon state="pending" size={14} /> {t('streak.todayPending')}</p>
        <p className="sp-rule">{t('streak.rule')}</p>
      </div>
    </div>,
    document.body,
  );
}
