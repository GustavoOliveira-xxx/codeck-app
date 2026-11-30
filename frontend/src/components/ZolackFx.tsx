import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { capability } from '../design-lab-v2/zolack/ZolackMoment';
import type { ClipId } from '../design-lab-v2/zolack/clipData';
import { motionReduced } from '../lib/fx';
import { useAuth } from '../lib/auth';
import { Zolack, type ZolackMove } from './Zolack';
import { StreakIcon } from './StreakUI';

const Zolack3D = lazy(() => import('../design-lab-v2/zolack/Zolack3D'));

/** O 3D só aparece quando o aparelho aguenta e o movimento não está reduzido; nos outros casos entra o GIF. */
function use3D() {
  const { me } = useAuth();
  const [cap] = useState(capability);
  return cap.ok && !motionReduced(me?.preferences?.reducedMotion);
}

type BeamInfo = { x: number; y: number; beam: number; impact: number; fix: number };

/**
 * Zolack 3D no canto da tela por uma cena. Com `target`, desenha o raio da lente até o elemento (o app real não tem o
 * painel holográfico do lab: o feixe atravessa a tela até a linha certa). No impacto chama `onImpact`.
 */
export function CornerZolack({ clip, gif, target, onImpact, onDone, mode = 'beam' }: { clip: ClipId; gif: ZolackMove; target?: () => HTMLElement | null; onImpact?: () => void; onDone: () => void; mode?: 'beam' | 'scan' }) {
  const ok3d = use3D();
  const stage = useRef<HTMLDivElement>(null);
  const glow = useRef<SVGLineElement>(null), core = useRef<SVGLineElement>(null), hit = useRef<SVGCircleElement>(null);
  const hitDone = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const finish = () => {
    setLeaving(true);
    setTimeout(() => { document.querySelector('.feedback, .block-tip.hint-open')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); onDone(); }, 420);
  };
  // A linha (ou a dica) precisa estar à vista antes do disparo; depois a tela volta para a faixa de resultado.
  useEffect(() => {
    target?.()?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ok3d) return; const t = setTimeout(() => { onImpact?.(); }, 300); const u = setTimeout(finish, 2600); return () => { clearTimeout(t); clearTimeout(u); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onBeam = (info: BeamInfo) => {
    const el = target?.(), st = stage.current;
    if (!el || !st || !glow.current || !core.current || !hit.current) return;
    const sr = st.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x1 = sr.left + info.x, y1 = sr.top + info.y;
    const scanY = mode === 'scan' ? r.top + r.height * ((performance.now() / 900) % 1) : r.top + r.height / 2;
    const x2 = r.left + Math.min(140, r.width / 2), y2 = scanY;
    const k = Math.min(1, info.beam * 1.05);
    for (const l of [glow.current, core.current]) {
      l.setAttribute('x1', String(x1)); l.setAttribute('y1', String(y1));
      l.setAttribute('x2', String(x1 + (x2 - x1) * k)); l.setAttribute('y2', String(y1 + (y2 - y1) * k));
      l.style.opacity = info.beam > 0.02 ? '1' : '0';
    }
    const f = 0.8 + Math.random() * 0.4;
    glow.current.style.strokeWidth = String((mode === 'scan' ? 8 : 16) * f);
    core.current.style.strokeWidth = String((mode === 'scan' ? 2 : 4.5) * f);
    hit.current.setAttribute('cx', String(x2)); hit.current.setAttribute('cy', String(y2));
    hit.current.setAttribute('r', String(info.impact * (16 + Math.random() * 6)));
    if ((info.fix > 0.5 || info.impact > 0.6) && !hitDone.current) { hitDone.current = true; onImpact?.(); }
  };
  // Portal no body: cartões com backdrop-filter viram o referencial de elementos fixos e desviariam o raio.
  return createPortal(
    <>
      {ok3d && target && (
        <svg className="zbeam" aria-hidden="true">
          <line ref={glow} className={mode === 'scan' ? 'glow scan' : 'glow'} style={{ opacity: 0 }} />
          <line ref={core} className="core" style={{ opacity: 0 }} />
          <circle ref={hit} className="hit" r="0" />
        </svg>
      )}
      <div className={`zcorner${leaving ? ' zout' : ''}`} ref={stage} aria-hidden="true">
        {ok3d ? (
          <Suspense fallback={null}>
            <Zolack3D clip={clip} amp={1.25} speed={1} autoplay interactive={false} externalTarget label=""
              onBeam={target ? onBeam : undefined} onEnd={() => { if (!hitDone.current) onImpact?.(); finish(); }}
              onError={() => { onImpact?.(); onDone(); }} />
          </Suspense>
        ) : <Zolack move={gif} size={140} decorative />}
      </div>
    </>,
    document.body,
  );
}

const MILESTONES = [7, 14, 30, 50, 100, 365];
export const nextMilestone = (n: number) => MILESTONES.find((m) => m > n) ?? n + 100;
export const isMilestone = (n: number) => MILESTONES.includes(n);

/** Comemoração grande (marco de ofensiva) ou escudo (proteção usada), uma vez, sobre a tela. */
export function ZolackModal({ kind, value, onClose, children }: { kind: 'marco' | 'escudo'; value: number; onClose: () => void; children?: ReactNode }) {
  const { t } = useI18n();
  const ok3d = use3D();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, []);
  return createPortal(
    <div className="zmodal" role="dialog" aria-modal="true" aria-label={kind === 'marco' ? `${t('streak.milestone')}: ${value}` : t('streak.shieldTitle')} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="zmodal-card">
        <div className="zmodal-stage">
          {ok3d ? (
            <Suspense fallback={<Zolack move={kind === 'marco' ? 'celebrate' : 'idle'} size={180} decorative />}>
              <Zolack3D clip={kind} amp={1.3} speed={1} autoplay interactive={false} label="" />
            </Suspense>
          ) : <Zolack move={kind === 'marco' ? 'celebrate' : 'idle'} size={180} decorative />}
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
