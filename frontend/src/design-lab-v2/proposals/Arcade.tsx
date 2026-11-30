import { useRef, type ReactNode } from 'react';
import '@fontsource/press-start-2p/latin-400.css';
import { Icon } from '../../design-lab/icons';
import { EXERCISES, LAB, LESSON, pt, XP_LESSON, type Demo } from '../engine';
import { inline } from '../text';
import { ActionBar, Bell, CodeLines, FixOptions, HintBox, LessonComplete, NavLinks, StreakChip, StreakPanel, todayState, useRetryFocus, ZGif } from '../ui';
import { StreakIcon } from '../StreakIcon';
import './arcade.css';

type ZFn = (k: 'milestone' | 'lesson' | 'hint') => ReactNode;
const LEVEL_XP = 200;

/** HUD superior: nível, barra de XP, combo e ofensiva. */
function Hud({ demo, stage }: { demo: Demo; stage?: string }) {
  const { state: s } = demo;
  const xp = 145 + s.xpToday;
  const combo = s.solved ? 5 : s.check && !s.check.ok ? 0 : 4;
  return (
    <header className="a-hud">
      <button type="button" className="a-logo" onClick={demo.actions.home} aria-label="CodeCK, voltar para Aprender">CK</button>
      <div className="a-level">
        <span className="a-px a-lv">NV 3</span>
        <span className="a-xpbar" role="progressbar" aria-label="XP do nível" aria-valuemin={0} aria-valuemax={LEVEL_XP} aria-valuenow={xp}>
          <span style={{ width: `${Math.min(100, (xp / LEVEL_XP) * 100)}%` }} />
        </span>
        <span className="a-xpn">{xp}/{LEVEL_XP} XP</span>
      </div>
      {stage && <span className="a-px a-stage" aria-label={`Fase ${stage}`}>{stage}</span>}
      <span className="a-combo" data-zero={combo === 0 ? '' : undefined} aria-label={`Combo: ${combo} acertos seguidos`}><span className="a-px">x{combo}</span><small>combo</small></span>
      <StreakChip demo={demo} className="a-chip" size={20} />
      <Bell />
    </header>
  );
}

function Home({ demo }: { demo: Demo }) {
  const { state: s, streak: st, actions } = demo;
  const ts = todayState(s, st);
  const done = st.studiedToday && s.pendingStreak === null;
  return (
    <main className="a-home">
      <section className="a-panel a-quest" aria-labelledby="a-quest-h">
        <p className="a-px a-k">Missão atual</p>
        <h1 id="a-quest-h">{pt(LESSON.title)}</h1>
        <p className="a-sub">Mundo HTML · fase 1-1 · chefe: exercício 5 de 5</p>
        <div className="a-stars" role="img" aria-label="4 de 5 exercícios concluídos">{EXERCISES.map((e, i) => <span key={e.id} className={i < (s.solved ? 5 : 4) ? 'on' : ''} aria-hidden="true" />)}</div>
        <button type="button" className="a-start" onClick={actions.open}><span className="a-px">{done ? 'Jogar de novo' : 'Continuar'}</span><Icon name="play" size={20} /></button>
      </section>
      <section className="a-panel a-streak" data-state={ts} aria-labelledby="a-streak-h">
        <h2 id="a-streak-h" className="a-px a-k">Sequência</h2>
        <button type="button" className="a-streak-btn" onClick={() => actions.panel(true)}
          aria-label={`${s.shownStreak} dias seguidos. ${done ? 'Hoje garantido' : 'Hoje pendente'}. Ver histórico, recorde e proteções`}>
          <StreakIcon state={ts} size={52} />
          <span className="a-px a-big">{s.shownStreak}</span>
        </button>
        <p className={done ? 'a-ok' : 'a-warn'}>{done ? 'Dia garantido' : 'Hoje pendente: jogue uma fase'}</p>
        {s.notice && <p className="a-note">{s.notice}</p>}
      </section>
      <section className="a-panel a-map" aria-labelledby="a-map-h">
        <h2 id="a-map-h" className="a-px a-k">Mapa</h2>
        <ol>
          {LAB.modules.map((m: any, i: number) => (
            <li key={m.id} data-on={i === 0 ? '' : undefined}><span className="a-px">{i + 1}</span> {pt(m.title)} <small>{i === 0 ? 'em jogo' : 'bloqueado'}</small></li>
          ))}
        </ol>
        <div className="a-z"><ZGif move="idle" size={76} decorative /></div>
      </section>
    </main>
  );
}

function Lesson({ demo, zolack }: { demo: Demo; zolack: ZFn }) {
  const { state: s } = demo;
  const root = useRef<HTMLDivElement>(null);
  useRetryFocus(root, s);
  if (s.screen === 'complete') return <main className="a-scroll a-done"><p className="a-px a-clear">Fase concluída</p><LessonComplete demo={demo} variant="arcade" zolack={(k) => zolack(k)} /></main>;
  return (
    <div className="a-lesson" ref={root}>
      <div className="a-scroll" tabIndex={0} role="region" aria-label="Exercício">
        <div className="a-work">
          <div className="a-panel a-brief">
            <p className="a-px a-k">Chefe da fase · depuração</p>
            <p className="a-q">{inline(pt(EXERCISES[4].prompt))}</p>
            <p className="a-reward"><Icon name="star" size={16} /> Recompensa: +{XP_LESSON} XP e combo x5</p>
          </div>
          <div className="a-panel a-codepanel"><CodeLines demo={demo} className="a-code" /></div>
          <div className="a-panel a-optpanel"><FixOptions demo={demo} className="a-opts" /><HintBox demo={demo} className="a-hint" /></div>
        </div>
      </div>
      <div className="a-bar"><ActionBar demo={demo} className="a-ab" hintLabel="Power-up: dica" /></div>
    </div>
  );
}

/** Arcade: HUD de videogame neon com nível, combo e fases. Fonte pixel só em títulos e números. */
export function Arcade({ demo, zolack }: { demo: Demo; zolack: ZFn }) {
  const { state: s } = demo;
  return (
    <div className="v2 p-arcade">
      <Hud demo={demo} stage={s.screen === 'home' ? undefined : '1-1'} />
      {s.screen === 'home' ? <div className="a-scroll"><Home demo={demo} /></div> : <Lesson demo={demo} zolack={zolack} />}
      {s.screen === 'home' && <NavLinks onHome={demo.actions.home} className="a-tabbar" />}
      <StreakPanel demo={demo} />
    </div>
  );
}
