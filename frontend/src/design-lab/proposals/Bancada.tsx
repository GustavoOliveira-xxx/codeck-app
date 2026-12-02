import { useEffect, useId, useRef, useState } from 'react';
import { CODE_EXERCISE, LAB, LESSON, pt, SAVED_CODE, type Demo } from '../engine';
import { Icon } from '../icons';
import { LabEditor, type LabEditorHandle } from '../LabEditor';
import { exampleBlock, LAST_SEEN, Text, textBlocks } from '../shared';
import './bench.css';

function Segments({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <span className="b-seg" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < done ? 'on' : ''} />)}
    </span>
  );
}

function TopBar({ demo, onHome }: { demo: Demo; onHome: () => void }) {
  const p = demo.progress;
  return (
    <header className="b-top">
      <button type="button" className="b-brand" onClick={onHome}><img src={`${import.meta.env.BASE_URL}brand/zolack-cabeca.svg`} alt="" width="24" height="24" /> CodeCK</button>
      <nav aria-label="Navegação principal" className="b-nav">
        <a href="#" aria-current="page" onClick={(e) => { e.preventDefault(); onHome(); }}><Icon name="learn" size={18} /> Aprender</a>
        <a href="#" onClick={(e) => e.preventDefault()}><Icon name="practice" size={18} /> Praticar</a>
        <a href="#" onClick={(e) => e.preventDefault()}><Icon name="lab" size={18} /> Laboratório</a>
        <a href="#" onClick={(e) => e.preventDefault()}><Icon name="profile" size={18} /> Perfil</a>
      </nav>
      <p className="b-kv" aria-label="Seu ritmo"><span>ofensiva <b>{p.streak}d</b></span><span>recorde <b>{p.best}d</b></span><span>proteções <b>{p.freezes}</b></span><span>xp <b>{p.xp}</b></span></p>
      <button type="button" className="b-icon-btn" aria-label="Avisos, 1 novo"><Icon name="bell" size={18} /><span className="b-dot" aria-hidden="true" /></button>
    </header>
  );
}

function Home({ demo }: { demo: Demo }) {
  const p = demo.progress;
  const excerpt = SAVED_CODE.split('\n').slice(3, 9);
  return (
    <div className="b-app">
      <TopBar demo={demo} onHome={() => demo.actions.goTo('home')} />
      <main className="b-home">
        <section className="b-last" aria-labelledby="b-last-h">
          <div className="b-last-head">
            <h1 id="b-last-h"><span className="b-path">javascript / fundamentos /</span> lacos-de-repeticao.js</h1>
            <p className="b-muted">Última sessão {LAST_SEEN} · exercício 5 de 5 · {pt(LESSON.title)}</p>
          </div>
          <div className="b-last-grid">
            <pre className="b-excerpt" aria-label="Trecho do seu código" tabIndex={0}><code>{excerpt.map((l, i) => <span key={i} className={i === 1 ? 'warn' : ''}><i aria-hidden="true">{i + 4}</i>{l}{'\n'}</span>)}</code></pre>
            <div className="b-last-result">
              {p.studiedToday ? (
                <p><Icon name="check" size={16} /> <b>3 de 3 testes</b>. Aula concluída hoje.</p>
              ) : (
                <>
                  <p className="b-fail"><Icon name="cross" size={16} /> <b>2 de 3 testes</b></p>
                  <p className="b-mono">entrada 15 · linha 15<br />esperado <b>FizzBuzz</b><br />obtido&nbsp;&nbsp; <b>Fizz</b></p>
                </>
              )}
            </div>
          </div>
          <button type="button" className="b-primary" onClick={demo.actions.open}><Icon name="play" size={16} /> Reabrir na bancada</button>
        </section>
        <section aria-labelledby="b-courses" className="b-courses">
          <h2 id="b-courses">Cursos</h2>
          <table>
            <thead><tr><th scope="col">Curso</th><th scope="col">Progresso</th><th scope="col">Última atividade</th></tr></thead>
            <tbody>
              <tr><td>JavaScript</td><td><Segments done={p.courseDone} total={p.courseTotal} label={`${p.courseDone} de ${p.courseTotal} aulas`} /> {p.courseDone}/{p.courseTotal}</td><td>{p.studiedToday ? 'hoje' : 'ontem'}</td></tr>
              {LAB.otherCourses.map((c: any, i: number) => {
                const d = [5, 1, 0][i];
                return <tr key={c.id}><td>{pt(c.title)}</td><td><Segments done={d} total={c.lessons} label={`${d} de ${c.lessons} aulas`} /> {d}/{c.lessons}</td><td>{['3 dias', '2 semanas', 'nunca'][i]}</td></tr>;
              })}
            </tbody>
          </table>
          <p className="b-muted"><Icon name="review" size={16} /> {p.reviewsDue} revisões vencidas · <a href="#" onClick={(e) => e.preventDefault()}>revisar agora</a></p>
        </section>
      </main>
    </div>
  );
}

type Pane = 'brief' | 'code' | 'out';

function Lesson({ demo }: { demo: Demo }) {
  const { state, actions, progress: p } = demo;
  const editor = useRef<LabEditorHandle>(null);
  const [pane, setPane] = useState<Pane>('code');
  const [briefTab, setBriefTab] = useState<'task' | 'lesson'>('task');
  const uid = useId();
  const r = state.report;
  const errors = r && r.status !== 'pass' ? 1 : 0;
  useEffect(() => { if (state.moment === 'error' || state.moment === 'hint' || state.moment === 'done') setPane('out'); else if (state.moment === 'resume' || state.moment === 'fixed') setPane('code'); }, [state.moment]);
  useEffect(() => {
    if (!state.focusLine) return;
    setPane('code');
    // Espera o painel de código ficar visível antes de mover o cursor e o foco.
    requestAnimationFrame(() => requestAnimationFrame(() => editor.current?.jumpTo(state.focusLine!)));
  }, [state.focusSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () => { actions.run(state.code); };

  const tabs: { id: Pane; label: string; icon: any }[] = [
    { id: 'brief', label: 'Enunciado', icon: 'brief' },
    { id: 'code', label: 'Código', icon: 'code' },
    { id: 'out', label: 'Saída', icon: 'terminal' },
  ];
  return (
    <div className="b-app">
      <TopBar demo={demo} onHome={() => actions.goTo('home')} />
      <div className="b-crumb">
        <span className="b-path">javascript / fundamentos /</span> lacos-de-repeticao.js
        <Segments done={p.exercisesDone} total={5} label={`${p.exercisesDone} de 5 exercícios`} />
        <span className="b-muted">exercício 5 de 5</span>
      </div>
      <div className="b-tabs" role="tablist" aria-label="Painéis">
        {tabs.map((t) => (
          <button key={t.id} role="tab" id={`${uid}-t-${t.id}`} aria-controls={`${uid}-p-${t.id}`} aria-selected={pane === t.id} onClick={() => setPane(t.id)}>
            <Icon name={t.icon} size={16} /> {t.label}{t.id === 'out' && errors > 0 && <span className="b-badge" aria-label="1 problema">1</span>}
          </button>
        ))}
      </div>
      <div className="b-work">
        <section className="b-pane b-brief" id={`${uid}-p-brief`} role="tabpanel" aria-labelledby={`${uid}-t-brief`} data-active={pane === 'brief'}>
          <div className="b-subtabs">
            <button aria-pressed={briefTab === 'task'} onClick={() => setBriefTab('task')}>Tarefa</button>
            <button aria-pressed={briefTab === 'lesson'} onClick={() => setBriefTab('lesson')}>Explicação</button>
          </div>
          {briefTab === 'task' ? (
            <div className="b-brief-body">
              <h2>FizzBuzz</h2>
              <Text body={CODE_EXERCISE.prompt} />
              <h3>Testes</h3>
              <ul className="b-tests">
                {CODE_EXERCISE.tests.map((t: any, i: number) => {
                  const tr = r?.tests[i];
                  return (
                    <li key={i} className={tr ? (tr.pass ? 'pass' : 'fail') : ''}>
                      <Icon name={tr ? (tr.pass ? 'check' : 'cross') : 'terminal'} size={16} />
                      <span>{i === 0 ? `entrada ${t.stdin.trim()}` : `oculto ${i}`}</span>
                      <span className="b-muted">{tr ? (tr.pass ? 'passou' : 'falhou') : 'não executado'}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="b-brief-body">
              <h2>{pt(LESSON.title)}</h2>
              {textBlocks().map((b: any, i: number) => <Text key={i} body={b.body} />)}
              <pre className="b-excerpt"><code>{exampleBlock().code}</code></pre>
            </div>
          )}
        </section>
        <section className="b-pane b-code" id={`${uid}-p-code`} role="tabpanel" aria-labelledby={`${uid}-t-code`} data-active={pane === 'code'}>
          <div className="b-filebar">
            <span className="b-file">exercicio.js{state.code !== SAVED_CODE && <span className="b-mod" aria-label="modificado"> ●</span>}</span>
            <div className="b-filebar-actions">
              {state.hintShown && !state.solved && <button type="button" className="b-ghost" onClick={actions.applyFix}>Aplicar correção (demo)</button>}
              <button type="button" className="b-primary" onClick={run} disabled={state.running}><Icon name="play" size={16} /> {state.running ? 'Executando…' : 'Executar testes'}</button>
            </div>
          </div>
          <LabEditor ref={editor} value={state.code} onChange={actions.setCode} theme="bench" reviewLine={r?.reviewLine ?? null} label="Editor: exercicio.js" onRun={run} minHeight={300} />
          <p className="b-status">Ctrl+Enter executa · JavaScript · {r ? `${r.passed}/${r.tests.length} testes` : 'ainda não executado nesta sessão'}</p>
        </section>
        <section className="b-pane b-out" id={`${uid}-p-out`} role="tabpanel" aria-labelledby={`${uid}-t-out`} data-active={pane === 'out'}>
          <div className="b-console" aria-live="polite">
            {!r && <p className="b-muted">$ node exercicio.js<br />Última execução ({LAST_SEEN}): 2 de 3 testes. Execute para ver o resultado atual.</p>}
            {r && (
              <>
                <p className={r.status === 'pass' ? 'b-pass' : 'b-fail'}><Icon name={r.status === 'pass' ? 'check' : 'cross'} size={16} /> <b>{r.title}</b></p>
                {r.diff && (
                  <div className="b-diff" role="table" aria-label={`Comparação da linha ${r.diff.line}`}>
                    <div role="row" className="b-diff-h"><span role="columnheader">linha</span><span role="columnheader">esperado</span><span role="columnheader">obtido</span></div>
                    {r.diff.line > 1 && <div role="row"><span role="cell">{r.diff.line - 1}</span><span role="cell">{r.tests[r.diff.testIndex].expected.split('\n')[r.diff.line - 2]}</span><span role="cell">igual</span></div>}
                    <div role="row" className="b-diff-bad"><span role="cell">{r.diff.line}</span><span role="cell">{r.diff.expected}</span><span role="cell">{r.diff.actual}</span></div>
                  </div>
                )}
                {r.status !== 'pass' && <p>{r.explanation}</p>}
                {r.reviewLine && r.status !== 'pass' && <button type="button" className="b-ghost" onClick={() => actions.focusLine(r.reviewLine!)}><Icon name="arrow" size={16} /> Abrir linha {r.reviewLine} no código</button>}
                {state.hintShown && !state.solved && <div className="b-hint"><span className="b-tag">dica</span><Text body={r.hint} /></div>}
                {!state.hintShown && r.status !== 'pass' && <button type="button" className="b-ghost" onClick={actions.hint}><Icon name="hint" size={16} /> Pedir dica</button>}
                {r.status === 'pass' && state.solved && (
                  <div className="b-done">
                    <p>+{p.xpGained} xp · ofensiva {p.streak}d · {pt(LAB.module.title)} {p.moduleDone}/{p.moduleTotal}</p>
                    <button type="button" className="b-primary">Próxima aula <Icon name="arrow" size={16} /></button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
      <footer className="b-statusbar"><span>Linha {r?.reviewLine ?? 1}</span><span>rascunho salvo</span><span>{p.exercisesDone}/5 exercícios</span></footer>
    </div>
  );
}

export function Bancada({ demo }: { demo: Demo }) {
  return <div className="p-bench">{demo.state.screen === 'home' ? <Home demo={demo} /> : <Lesson demo={demo} />}</div>;
}
