import { useRef, type ReactNode } from 'react';
import { Icon } from '../../design-lab/icons';
import { EXERCISES, LAB, pt, type Demo } from '../engine';
import { inline, Md, textBlocks } from '../text';
import { ActionBar, Bell, CodeLines, FixOptions, HintBox, LessonComplete, NavLinks, StreakChip, StreakPanel, StreakResume, useRetryFocus } from '../ui';
import './bench.css';

function Top({ demo, lesson }: { demo: Demo; lesson: boolean }) {
  const done = demo.state.solved ? 5 : 4;
  return (
    <header className="b-top">
      <button type="button" className="b-logo" onClick={demo.actions.home} aria-label="CodeCK, voltar para Aprender"><img src={`${import.meta.env.BASE_URL}brand/zolack-cabeca.svg`} alt="" width={30} height={30} /></button>
      {lesson ? (
        <div className="b-crumb">
          <span className="b-path">html / estrutura / <strong>receitas.html</strong></span>
          <span className="b-steps" role="img" aria-label={`${done} de 5 exercícios`}>{EXERCISES.map((e, i) => <i key={e.id} className={i < done ? 'on' : i === 4 ? 'cur' : ''} />)}</span>
        </div>
      ) : <NavLinks onHome={demo.actions.home} className="b-nav" />}
      <div className="b-tools"><StreakChip demo={demo} /><Bell /></div>
    </header>
  );
}

function Home({ demo }: { demo: Demo }) {
  const { state: s } = demo;
  return (
    <main className="b-home">
      <StreakResume demo={demo} variant="bancada" />
      <section className="b-stats" aria-label="Resumo de hoje">
        <div><span className="b-k">XP hoje</span><strong>{s.xpToday}</strong></div>
        <div><span className="b-k">Revisões</span><strong>6</strong></div>
        <div><span className="b-k">Módulo</span><strong>{s.solved ? 1 : 0}/{LAB.module.lessons.length}</strong></div>
      </section>
      <section className="b-queue" aria-labelledby="b-q">
        <h2 id="b-q">Fila de estudo</h2>
        <ol>
          {LAB.module.lessons.map((l: any, i: number) => (
            <li key={l.id} data-cur={i === 0 ? '' : undefined}><span className="b-q-n">{String(i + 1).padStart(2, '0')}</span><span>{pt(l.title)}</span><span className="b-q-m">{l.minutes} min</span></li>
          ))}
        </ol>
      </section>
    </main>
  );
}

/** Resultado do arquivo: a aba do navegador e a árvore que o navegador montou. Fica colado ao código. */
function Result({ demo }: { demo: Demo }) {
  const { state: s } = demo;
  const fixed = s.solved;
  const showTree = s.hintShown || s.solved;
  return (
    <section className="b-result" aria-label="Resultado">
      <div className="b-browser">
        <div className="b-tab"><span className="b-tab-dot" aria-hidden="true" /> Receitas</div>
        <div className="b-page"><p className="b-h1">Receitas da vó</p></div>
      </div>
      <div className={`b-validator${fixed ? ' ok' : ''}`}>
        <Icon name={fixed ? 'check' : 'cross'} size={16} />
        <span>{fixed ? 'Validador: documento válido' : 'Validador: 1 erro de estrutura'}</span>
      </div>
      {showTree ? (
        <div className="b-tree" aria-label="Árvore do documento">
          <p className="b-tree-k">Árvore do documento</p>
          <ul>
            <li><span className="b-node">html</span>
              <ul>
                <li className="b-part"><span className="b-node">head</span> <em>metadados</em>
                  <ul><li><span className="b-node">meta</span></li>{fixed && <li className="b-moved"><span className="b-node">title</span></li>}</ul>
                </li>
                <li className="b-part"><span className="b-node">body</span> <em>conteúdo visível</em>
                  <ul>{!fixed && <li><span className="b-node">title</span></li>}<li><span className="b-node">h1</span></li></ul>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      ) : <p className="b-tree-off">A árvore do documento aparece com a dica.</p>}
    </section>
  );
}

function Lesson({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  const root = useRef<HTMLDivElement>(null);
  useRetryFocus(root, s);
  if (s.screen === 'complete') return <main className="b-scroll b-done"><LessonComplete demo={demo} variant="bancada" zolack={(k) => zolack(k)} /></main>;
  return (
    <div className="b-lesson" ref={root}>
      <div className="b-scroll">
        <div className="b-work">
          <div className="b-brief">
            <p className="b-k">Exercício 5 de 5 · depuração</p>
            <p className="b-prompt">{inline(pt(EXERCISES[4].prompt))}</p>
            <details className="b-theory"><summary><Icon name="brief" size={16} /> Rever a explicação da aula</summary><Md body={textBlocks()[0].body} className="b-md" /></details>
          </div>
          <div className="b-editor">
            <div className="b-file"><Icon name="code" size={16} /> receitas.html</div>
            <CodeLines demo={demo} className="b-code" />
          </div>
          <Result demo={demo} />
          <div className="b-answer">
            <FixOptions demo={demo} className="b-opts" />
            <HintBox demo={demo} className="b-hint" />
          </div>
        </div>
      </div>
      <div className="b-bar"><ActionBar demo={demo} className="b-ab" /></div>
    </div>
  );
}

export function Bancada({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  return (
    <div className="v2 p-bancada">
      <Top demo={demo} lesson={s.screen !== 'home'} />
      {s.screen === 'home' ? <div className="b-scroll"><Home demo={demo} /></div> : <Lesson demo={demo} zolack={zolack} />}
      {s.screen === 'home' && <NavLinks onHome={demo.actions.home} className="b-tabbar" />}
      <StreakPanel demo={demo} />
    </div>
  );
}
