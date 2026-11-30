import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Demo } from '../engine';
import { useAnim } from '../motion';
import { scrollIntoContainer, ZGif } from '../ui';
import { capability } from './ZolackMoment';
import { zOption, type ZConfig, type ZSpot } from './spots';

const Zolack3D = lazy(() => import('./Zolack3D'));

type Active = { spot: ZSpot; key: number };

/**
 * Camada do Zolack sobre a prévia. Decide o momento pelo estado da aula e mostra a opção configurada: GIF no canto
 * por alguns segundos ou a cena 3D. No acerto com o raio, a lente dispara até a linha com erro na tela e o código se
 * conserta no instante do impacto. Não recebe cliques (pointer-events: none).
 */
export function ZolackOverlay({ demo, cfg, proposal }: { demo: Demo; cfg: ZConfig; proposal: string }) {
  const { state: s, actions } = demo;
  const anim = useAnim();
  const root = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const glow = useRef<SVGLineElement>(null), core = useRef<SVGLineElement>(null), hit = useRef<SVGCircleElement>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [leaving, setLeaving] = useState(false);
  const fixed = useRef(false);
  const [cap] = useState(capability);

  // Escolhe o momento a partir das mudanças do estado.
  useEffect(() => {
    let spot: ZSpot | null = null;
    if (s.screen === 'lesson' && s.check?.ok && s.moment === 'correct') spot = 'correct';
    else if (s.screen === 'lesson' && s.moment === 'error' && s.check && !s.check.ok) spot = 'error';
    else if (s.screen === 'lesson' && s.moment === 'hint' && proposal !== 'oficina') spot = 'hint';
    else if (s.screen === 'home' && s.notice) spot = 'freeze';
    else if (s.screen === 'home') spot = 'home';
    fixed.current = false;
    setLeaving(false);
    if (!spot) { setActive(null); return; }
    const opt = zOption(cfg, spot);
    const use3d = opt.kind === '3d' && cap.ok && !anim.reduced;
    if (spot === 'correct' && !(use3d && opt.clip === 'raio')) {
      // Sem raio: o código se conserta sozinho logo depois do acerto.
      const t = setTimeout(() => actions.showFix(), anim.reduced ? 0 : 450 / anim.speed);
      setActive(opt.kind === 'none' ? null : { spot, key: s.fx.n });
      return () => clearTimeout(t);
    }
    if (spot === 'home' && opt.kind === 'gif') { setActive(null); return; } // o GIF da tela inicial já está na proposta
    setActive(opt.kind === 'none' ? null : { spot, key: s.fx.n });
  }, [s.moment, s.fx.n, s.screen, s.notice, cfg, proposal]); // eslint-disable-line react-hooks/exhaustive-deps

  // GIF some sozinho depois de alguns segundos.
  useEffect(() => {
    if (!active) return;
    const opt = zOption(cfg, active.spot);
    if (opt.kind === '3d' && cap.ok && !anim.reduced) return;
    const t = setTimeout(() => setLeaving(true), 2600);
    const u = setTimeout(() => setActive(null), 3000);
    return () => { clearTimeout(t); clearTimeout(u); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // No raio, a linha com erro precisa estar visível antes do disparo.
  useEffect(() => {
    if (active?.spot !== 'correct') return;
    const line = root.current?.parentElement?.querySelector<HTMLElement>('.cl-line[data-n="7"]');
    if (line) scrollIntoContainer(line, 80);
  }, [active]);

  if (!active) return null;
  const opt = zOption(cfg, active.spot);
  const use3d = opt.kind === '3d' && cap.ok && !anim.reduced && opt.clip;
  const raio = use3d && opt.clip === 'raio';

  const onBeam = (info: { x: number; y: number; beam: number; impact: number; fix: number }) => {
    const ov = root.current, st = stageRef.current;
    if (!ov || !st || !glow.current || !core.current || !hit.current) return;
    const line = ov.parentElement?.querySelector<HTMLElement>('.cl-line[data-n="7"], .cl-line[data-n="5"].is-moved');
    const or = ov.getBoundingClientRect();
    const k = or.width / (ov.offsetWidth || 1);
    const sr = st.getBoundingClientRect();
    const x1 = (sr.left - or.left) / k + info.x, y1 = (sr.top - or.top) / k + info.y;
    let x2 = x1 + 200, y2 = y1 - 40;
    if (line) {
      const lr = line.getBoundingClientRect();
      x2 = (lr.left - or.left) / k + Math.min(150, lr.width / (2 * k));
      y2 = (lr.top - or.top + lr.height / 2) / k;
    }
    const on = info.beam > 0.02;
    const px = x1 + (x2 - x1) * Math.min(1, info.beam * 1.05), py = y1 + (y2 - y1) * Math.min(1, info.beam * 1.05);
    for (const l of [glow.current, core.current]) {
      l.setAttribute('x1', String(x1)); l.setAttribute('y1', String(y1));
      l.setAttribute('x2', String(px)); l.setAttribute('y2', String(py));
      l.style.opacity = on ? '1' : '0';
    }
    const flick = 0.8 + Math.random() * 0.4;
    glow.current.style.strokeWidth = String(16 * flick);
    core.current.style.strokeWidth = String(4.5 * flick);
    hit.current.setAttribute('cx', String(x2)); hit.current.setAttribute('cy', String(y2));
    hit.current.setAttribute('r', String(info.impact * (16 + Math.random() * 6)));
    if (info.impact > 0.3 && line && !line.classList.contains('is-zapped')) line.classList.add('is-zapped');
    if (info.fix > 0.5 && !fixed.current) { fixed.current = true; actions.showFix(); }
  };

  const right = active.spot === 'home' || active.spot === 'freeze';
  const top = active.spot === 'error' || active.spot === 'hint';
  return (
    <div className={`zo${leaving ? ' zo-out' : ''}`} ref={root} aria-hidden="true" key={active.key}>
      {raio && (
        <svg className="zo-svg">
          <line ref={glow} className="zo-beam-glow" style={{ opacity: 0 }} />
          <line ref={core} className="zo-beam-core" style={{ opacity: 0 }} />
          <circle ref={hit} className="zo-hit" r="0" />
        </svg>
      )}
      <div className={`zo-stage${right ? ' at-right' : ''}${top ? ' at-top' : ''}${use3d ? '' : ' is-gif'}`} ref={stageRef}>
        {use3d ? (
          <div className="zm" style={{ width: '100%', height: '100%' }}>
            <Suspense fallback={null}>
              <Zolack3D clip={opt.clip!} amp={anim.level === 'exagerado' ? 1.25 : 1} speed={anim.speed} autoplay interactive={false} externalTarget={!!raio}
                label="" onBeam={raio ? onBeam : undefined}
                onEnd={() => { if (!fixed.current && raio) actions.showFix(); setLeaving(true); setTimeout(() => setActive(null), 420); }}
                onError={() => { if (raio) actions.showFix(); setActive(null); }} />
            </Suspense>
          </div>
        ) : <ZGif move={opt.gif ?? 'think'} size={120} decorative />}
      </div>
    </div>
  );
}
