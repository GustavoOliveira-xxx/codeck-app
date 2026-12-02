import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { Zolack } from './Zolack';
import { StreakIcon } from './StreakUI';

const MILESTONES = [7, 14, 30, 50, 100, 365];
export const nextMilestone = (n: number) => MILESTONES.find((m) => m > n) ?? n + 100;
export const isMilestone = (n: number) => MILESTONES.includes(n);

/** Comemoração grande (marco de ofensiva) ou proteção usada, uma vez, sobre a tela, com o GIF original. */
export function ZolackModal({ kind, value, onClose, children }: { kind: 'marco' | 'escudo'; value: number; onClose: () => void; children?: ReactNode }) {
  const { t } = useI18n();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, []);
  return createPortal(
    <div className="zmodal" role="dialog" aria-modal="true" aria-label={kind === 'marco' ? `${t('streak.milestone')}: ${value}` : t('streak.shieldTitle')} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="zmodal-card">
        <div className="zmodal-stage">
          <Zolack move={kind === 'marco' ? 'celebrate' : 'idle'} size="lg" decorative />
        </div>
        {kind === 'marco' ? (<>
          <p className="zmodal-num"><StreakIcon state="milestone" size={44} /> {value}</p>
          <p className="zmodal-title">{t('streak.milestone')}</p>
          <p className="zmodal-text">{t('streak.milestoneText', { n: nextMilestone(value) })}</p>
        </>) : (<>
          <p className="zmodal-title">{t('streak.shieldTitle')}</p>
          <p className="zmodal-text">{t('streak.shieldText', { n: value })}</p>
        </>)}
        {children}
        <button ref={btn} type="button" className="btn gold block" onClick={onClose}>{t('streak.keepGoing')}</button>
      </div>
    </div>,
    document.body,
  );
}
