import { useEffect, useRef } from 'react';
import { CODE_EXERCISE, EXERCISES, LAB, LESSON, pt, type Demo } from '../engine';
import { Icon } from '../icons';
import { LabEditor, type LabEditorHandle } from '../LabEditor';
import { annotate, containerWidth, exampleBlock, flowBlock, LAST_RESULT, LAST_SEEN, scrollWithin, Text, textBlocks, tipBlock } from '../shared';
import './manual.css';

const TYPE_LABEL: Record<string, string> = { output: 'Interpretar a saída', multiple_choice: 'Escolha', order: 'Ordenar linhas', debug: 'Depuração', code: 'Programa' };

function Masthead({ demo, onHome }: { demo: Demo; onHome?: () => void }) {
  const p = demo.progress;
  return (
    <header className="m-mast">
      <button type="button" className="m-wordmark" onClick={onHome}>CodeCK <span>caderno de estudos</span></button>
      <nav aria-label="Navegação principal" className="m-nav">
        <a href="#" aria-current="page" onClick={(e) => { e.preventDefault(); onHome?.(); }}>Aprender</a>
        <a href="#" onClick={(e) => e.preventDefault()}>Praticar</a>
        <a href="#" onClick={(e) => e.preventDefault()}>Laboratório</a>
        <a href="#" onClick={(e) => e.preventDefault()}>Perfil</a>
        <a href="#" onClick={(e) => e.preventDefault()} className="m-notices">Avisos <span className="m-count">1</span></a>
      </nav>
      <p className="m-streak">{p.streak} dias seguidos · recorde {p.best} · {p.freezes} proteções · {p.xp} XP</p>
    </header>
  );
}

function Home({ demo }: { demo: Demo }) {
  const p = demo.progress;
  return (
    <div className="m-page">
      <Masthead demo={demo} />
      <main className="m-home">
        <section className="m-continue" aria-labelledby="m-cont">
          <p className="m-kicker">Continue a leitura</p>
          <h1 id="m-cont">{pt(LESSON.title)}</h1>
          <p className="m-where"><Icon name="bookmark" size={18} /> JavaScript · {pt(LAB.module.title)} · aula 3 · <strong>exercício 5 de 5</strong></p>
          <p className="m-last">Você parou no FizzBuzz {LAST_SEEN}. {p.studiedToday ? 'Aula concluída hoje.' : LAST_RESULT}</p>
          <div className="m-actions">
            <button type="button" className="m-btn" onClick={demo.actions.open}>{p.studiedToday ? 'Abrir a aula' : 'Retomar no exercício 5'} <Icon name="arrow" size={18} /></button>
            <button type="button" className="m-link" onClick={demo.actions.open}>Rever a explicação</button>
          </div>
        </section>
        <section aria-labelledby="m-toc" className="m-toc-home">
          <h2 id="m-toc">Seus cadernos</h2>
          <ol className="m-leaders">
            <li><span>JavaScript</span><i aria-hidden="true" /><span>{p.courseDone} de {p.courseTotal} aulas</span></li>
            {LAB.otherCourses.map((c: any, i: number) => (
              <li key={c.id}><span>{pt(c.title)}</span><i aria-hidden="true" /><span>{[5, 1, 0][i]} de {c.lessons} aulas</span></li>
            ))}
          </ol>
          <p className="m-review"><Icon name="review" size={18} /> {p.reviewsDue} exercícios para revisar hoje. <a href="#" onClick={(e) => e.preventDefault()}>Abrir revisão</a></p>
        </section>
      </main>
    </div>
  );
}

function Lesson({ demo }: { demo: Demo }) {
  const { state, actions, progress: p } = demo;
  const editor = useRef<LabEditorHandle>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const exRef = useRef<HTMLElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const ex = annotate(exampleBlock().code);
  const flow = flowBlock();
  const r = state.report;
  useEffect(() => {
    // Retomar leva à marca de leitura; erro, dica e progresso levam ao exercício.
    const narrow = containerWidth(exRef.current) < 900;
    if (state.moment === 'resume') scrollWithin(markRef.current, 12);
    else if (state.moment === 'done') scrollWithin(narrow ? endRef.current : exRef.current, 12);
    else if (['error', 'hint'].includes(state.moment)) scrollWithin(narrow ? noteRef.current : exRef.current, 12);
    else if (state.moment === 'fixed') scrollWithin(exRef.current, 12);
  }, [state.moment]);
  useEffect(() => { if (state.focusLine) editor.current?.jumpTo(state.focusLine); }, [state.focusSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const sections = [
    { id: 'm-s1', n: '1', label: 'A ideia' },
    { id: 'm-s2', n: '2', label: 'Exemplo anotado' },
    { id: 'm-s3', n: '3', label: 'O caminho de uma volta' },
    { id: 'm-s4', n: '4', label: 'Exercícios' },
  ];
  return (
    <div className="m-page">
      <Masthead demo={demo} onHome={() => actions.goTo('home')} />
      <div className="m-lesson">
        <details className="m-index-mobile">
          <summary>Sumário · exercício {state.solved ? '5 concluído' : '5 de 5'}</summary>
          <IndexList sections={sections} solved={state.solved} />
        </details>
        <aside className="m-index" aria-label="Sumário da aula">
          <p className="m-kicker">Sumário</p>
          <IndexList sections={sections} solved={state.solved} />
          <div className="m-rule" role="img" aria-label={`${p.exercisesDone} de 5 exercícios concluídos`}>
            {EXERCISES.map((e, i) => <span key={e.id} className={i < p.exercisesDone ? 'on' : ''} />)}
          </div>
          <p className="m-small">{p.exercisesDone} de 5 exercícios</p>
        </aside>
        <article className="m-body">
          <p className="m-kicker">JavaScript · {pt(LAB.module.title)} · aula 3 de 3</p>
          <h1>{pt(LESSON.title)}</h1>
          <div className="m-dek"><Text body={LESSON.objective} /></div>

          <h2 id="m-s1"><span>1</span> A ideia</h2>
          {textBlocks().map((b: any, i: number) => <Text key={i} body={b.body} />)}

          <h2 id="m-s2"><span>2</span> Exemplo anotado</h2>
          <figure className="m-annotated">
            <pre tabIndex={0} aria-label="Código do exemplo"><code>{ex.lines.map((l, i) => (
              <span key={i} className="m-line"><span className="m-ln" aria-hidden="true">{i + 1}</span>{l.code}{l.note && <sup className="m-callout">{l.note}</sup>}{'\n'}</span>
            ))}</code></pre>
            <ol className="m-notes" aria-label="Anotações do exemplo">{ex.notes.map((n) => <li key={n.n} value={n.n}>{n.text}</li>)}</ol>
          </figure>

          <h2 id="m-s3"><span>3</span> O caminho de uma volta</h2>
          <ol className="m-flow" aria-label="Fluxo do laço for">
            {flow.nodes.map((n: any) => <li key={n.id} className={n.kind}>{pt(n.label)}</li>)}
          </ol>
          <aside className="m-editor-note"><p className="m-kicker">Nota</p><Text body={tipBlock().body} /></aside>

          <h2 id="m-s4"><span>4</span> Exercícios</h2>
          <ol className="m-solved">
            {EXERCISES.slice(0, 4).map((e, i) => (
              <li key={e.id}><Icon name="check" size={16} /> <span>4.{i + 1} {TYPE_LABEL[e.type]}</span> <span className="m-small">resolvido</span></li>
            ))}
          </ol>

          <div ref={markRef} className="m-mark" id="m-marca">
            <span className="m-ribbon" aria-hidden="true" />
            <p><strong>{state.solved ? 'Marca de leitura movida' : 'Você parou aqui'}</strong> · {state.solved ? 'aula concluída agora' : `${LAST_SEEN}, rascunho salvo`}</p>
          </div>

          <section className="m-exercise" aria-labelledby="m-ex5" ref={exRef}>
            <h3 id="m-ex5">4.5 Programa: FizzBuzz</h3>
            <Text body={CODE_EXERCISE.prompt} />
            <p className="m-small">Exemplo: entrada <code>5</code> deve imprimir <code>1 2 Fizz 4 Buzz</code>, uma linha por número. Mais dois casos ocultos.</p>
            <div className="m-editor-frame">
              <LabEditor ref={editor} value={state.code} onChange={actions.setCode} theme="paper" reviewLine={r?.reviewLine ?? null} label="Seu programa FizzBuzz" onRun={() => actions.run(state.code)} />
            </div>
            <div className="m-actions">
              <button type="button" className="m-btn" onClick={() => actions.run(state.code)} disabled={state.running}>{state.running ? 'Conferindo…' : 'Conferir'} <span className="m-kbd">Ctrl+Enter</span></button>
              {!state.hintShown && !state.solved && <button type="button" className="m-link" onClick={actions.hint}>Ver dica¹</button>}
              {state.hintShown && !state.solved && <button type="button" className="m-link" onClick={actions.applyFix}>Reordenar as condições (demonstração)</button>}
            </div>

            {r && r.status !== 'pass' && (
              <div className="m-erratum" role="status" aria-live="polite" ref={noteRef}>
                <p className="m-kicker">Nota de revisão</p>
                <h4>{r.title}</h4>
                <p>{r.explanation}</p>
                {r.diff && (
                  <table className="m-diff"><caption>Saída para a entrada {r.tests[r.diff.testIndex].stdin.trim()}, linha {r.diff.line}</caption>
                    <thead><tr><th scope="col">Esperado</th><th scope="col">Obtido</th></tr></thead>
                    <tbody><tr><td>{r.diff.expected}</td><td><del>{r.diff.actual}</del></td></tr></tbody></table>
                )}
                {r.reviewLine && <button type="button" className="m-link" onClick={() => actions.focusLine(r.reviewLine!)}>Ir para a linha {r.reviewLine} do programa</button>}
              </div>
            )}
            {state.hintShown && !state.solved && (
              <div className="m-footnote" role="note"><sup>1</sup> <Text body={r?.hint || 'Teste primeiro o caso mais específico.'} /></div>
            )}
            {state.solved && (!r || r.status === 'pass') && (
              <div className="m-colophon" role="status" aria-live="polite" ref={endRef}>
                <p className="m-kicker">Aula concluída</p>
                <p className="m-big">Todos os testes passaram.</p>
                <p>+{p.xpGained} XP · {p.streak} dias seguidos · {p.moduleDone} de {p.moduleTotal} aulas de {pt(LAB.module.title)}</p>
                <button type="button" className="m-btn">Próximo capítulo: Funções <Icon name="arrow" size={18} /></button>
              </div>
            )}
          </section>
        </article>
      </div>
    </div>
  );
}

function IndexList({ sections, solved }: { sections: { id: string; n: string; label: string }[]; solved: boolean }) {
  const go = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const target = e.currentTarget.closest('.p-manual')?.querySelector<HTMLElement>(`#${id}`) ?? null;
    scrollWithin(target, 12);
    target?.setAttribute('tabindex', '-1');
    target?.focus({ preventScroll: true });
  };
  return (
    <ol className="m-index-list">
      {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} onClick={(e) => go(e, s.id)}><span>{s.n}</span>{s.label}</a></li>)}
      <li className="m-index-mark"><a href="#m-marca" onClick={(e) => go(e, 'm-marca')}><Icon name="bookmark" size={16} /> {solved ? 'Concluída' : 'Onde parei: 4.5'}</a></li>
    </ol>
  );
}

export function Manual({ demo }: { demo: Demo }) {
  return <div className="p-manual">{demo.state.screen === 'home' ? <Home demo={demo} /> : <Lesson demo={demo} />}</div>;
}
