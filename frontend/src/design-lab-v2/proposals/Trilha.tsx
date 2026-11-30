import { useRef, type ReactNode } from 'react';
import { Icon } from '../../design-lab/icons';
import { EXERCISES, LAB, pt, type Demo } from '../engine';
import { inline } from '../text';
import { ActionBar, CodeLines, FixOptions, HintBox, LessonComplete, NavLinks, StreakChip, StreakPanel, todayState, useRetryFocus, ZGif } from '../ui';
import { StreakIcon } from '../StreakIcon';
import './trail.css';

type ZFn = (k: 'milestone' | 'lesson' | 'hint') => ReactNode;

/** Barra superior: ofensiva, XP e nível sempre à vista, como num jogo de trilha. */
function Top({ demo }: { demo: Demo }) {
  const { state: s } = demo;
  return (
    <header className="t-top">
      <span className="t-flag" role="img" aria-label="Curso: HTML"><span aria-hidden="true">&lt;/&gt;</span></span>
      <div className="t-stats">
        <StreakChip demo={demo} className="t-chip" />
        <span className="t-stat t-xp" aria-label={`${145 + s.xpToday} XP no total`}><Icon name="star" size={20} /> {145 + s.xpToday}</span>
        <span className="t-stat t-crown" aria-label="Nível 3"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor" /></svg> 3</span>
      </div>
    </header>
  );
}

const NODES = [
  { label: 'Estrutura de um documento HTML', icon: 'code' as const },
  { label: 'Títulos, parágrafos e ênfase', icon: 'brief' as const },
  { label: 'Links e imagens', icon: 'eye' as const },
  { label: 'Revisão da unidade', icon: 'review' as const },
  { label: 'Baú de XP', icon: 'star' as const },
];
const OFFSETS = [0, 62, 34, -40, -70];

function Home({ demo }: { demo: Demo }) {
  const { state: s, streak: st, actions } = demo;
  const ts = todayState(s, st);
  const done = st.studiedToday && s.pendingStreak === null;
  return (
    <main className="t-home">
      <section className="t-unit" aria-labelledby="t-unit-h">
        <div>
          <p className="t-unit-k">Unidade 1 · Seção HTML</p>
          <h1 id="t-unit-h">Estrutura</h1>
          <p className="t-unit-sub">Monte o esqueleto de uma página</p>
        </div>
        <button type="button" className="t-guide" onClick={(e) => e.preventDefault()}><Icon name="brief" size={20} /> Guia</button>
      </section>

      <section className="t-today" data-state={ts} aria-label="Ofensiva de hoje">
        <button type="button" className="t-today-flame" onClick={() => actions.panel(true)} aria-label={`${s.shownStreak} dias seguidos. ${done ? 'Hoje garantido' : 'Hoje pendente'}. Ver histórico`}>
          <StreakIcon state={ts} size={40} />
          <strong>{s.shownStreak}</strong>
        </button>
        <p>{done ? <><strong>Dia garantido.</strong> Volte amanhã para manter a sequência.</> : <><strong>Hoje pendente.</strong> Uma aula mantém sua ofensiva de {s.shownStreak} dias.</>}</p>
      </section>

      <ol className="t-path" aria-label="Trilha da unidade">
        {NODES.map((n, i) => {
          const state = i === 0 ? (s.solved ? 'done' : 'current') : i === 1 && s.solved ? 'current' : 'locked';
          return (
            <li key={n.label} className={`t-node t-${state}`} style={{ '--x': `${OFFSETS[i]}px` } as React.CSSProperties}>
              {state === 'current' && (
                <span className="t-bubble" aria-hidden="true">{i === 0 ? 'Continuar' : 'Começar'}</span>
              )}
              <button type="button" className="t-node-btn" disabled={state === 'locked'} onClick={i === 0 ? actions.open : undefined}
                aria-label={`${n.label}. ${state === 'done' ? 'Concluída' : state === 'current' ? (i === 0 ? 'Continuar aula, exercício 5 de 5' : 'Próxima aula') : 'Bloqueada'}`}>
                <span className="t-node-face">{state === 'done' ? <Icon name="check" size={34} /> : state === 'locked' ? <Icon name={n.icon} size={30} /> : <Icon name={n.icon} size={34} />}</span>
              </button>
              {state === 'current' && i === 0 && <span className="t-ring" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
      <div className="t-mascot"><ZGif move="wave" size={96} decorative /></div>
      <p className="t-hint-row"><Icon name="review" size={18} /> 6 exercícios para revisar hoje · {LAB.modules.length} unidades no curso</p>
    </main>
  );
}

function Lesson({ demo, zolack }: { demo: Demo; zolack: ZFn }) {
  const { state: s, actions } = demo;
  const root = useRef<HTMLDivElement>(null);
  useRetryFocus(root, s);
  if (s.screen === 'complete') {
    return <main className="t-scroll t-done"><LessonComplete demo={demo} variant="trilha" zolack={(k) => zolack(k)} /></main>;
  }
  const pct = ((s.solved ? 5 : 4) / 5) * 100;
  return (
    <div className="t-lesson" ref={root}>
      <header className="t-focus-top">
        <button type="button" className="t-x" onClick={actions.home} aria-label="Sair da aula"><Icon name="cross" size={26} /></button>
        <div className="t-progress" role="progressbar" aria-label="Progresso da aula" aria-valuemin={0} aria-valuemax={5} aria-valuenow={s.solved ? 5 : 4}>
          <span style={{ width: `${pct}%` }}><i /></span>
        </div>
        <StreakChip demo={demo} className="t-chip" size={20} />
      </header>
      <div className="t-scroll" tabIndex={0} role="region" aria-label="Exercício">
        <div className="t-card">
          <p className="t-tag"><Icon name="wrench" size={16} /> Depuração · exercício 5 de 5</p>
          <h1 className="t-q">{inline(pt(EXERCISES[4].prompt))}</h1>
          <CodeLines demo={demo} className="t-code" />
          <FixOptions demo={demo} className="t-opts" />
          <HintBox demo={demo} className="t-hintbox" />
        </div>
      </div>
      <div className="t-bar"><ActionBar demo={demo} className="t-ab" hintLabel="Dica" /></div>
    </div>
  );
}

/** Trilha: a direção mais próxima do Duolingo. Caminho de aulas em zigue-zague e lição em tela de foco. */
export function Trilha({ demo, zolack }: { demo: Demo; zolack: ZFn }) {
  const { state: s } = demo;
  return (
    <div className="v2 p-trilha">
      {s.screen === 'home' ? (
        <>
          <Top demo={demo} />
          <div className="t-scroll"><Home demo={demo} /></div>
          <NavLinks onHome={demo.actions.home} className="t-tabbar" />
        </>
      ) : <Lesson demo={demo} zolack={zolack} />}
      <StreakPanel demo={demo} />
    </div>
  );
}
