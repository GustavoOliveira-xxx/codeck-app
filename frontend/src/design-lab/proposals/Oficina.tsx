import { useEffect, useRef } from 'react';
import { CODE_EXERCISE, EXERCISES, LAB, LESSON, pt, type Demo } from '../engine';
import { Icon } from '../icons';
import { LabEditor, type LabEditorHandle } from '../LabEditor';
import { containerWidth, LAST_SEEN, scrollWithin, Text, Zolack3D } from '../shared';
import './workshop.css';

function Header({ onHome }: { onHome: () => void }) {
  return (
    <header className="w-top">
      <button type="button" className="w-brand" onClick={onHome}><img src={`${import.meta.env.BASE_URL}logo-160.png`} alt="" width="34" height="36" /> <span>CodeCK</span></button>
      <nav aria-label="Navegação principal" className="w-nav">
        <a href="#" aria-current="page" onClick={(e) => { e.preventDefault(); onHome(); }}><Icon name="learn" size={20} /><span>Aprender</span></a>
        <a href="#" onClick={(e) => e.preventDefault()}><Icon name="practice" size={20} /><span>Praticar</span></a>
        <a href="#" onClick={(e) => e.preventDefault()}><Icon name="lab" size={20} /><span>Laboratório</span></a>
        <a href="#" onClick={(e) => e.preventDefault()}><Icon name="profile" size={20} /><span>Perfil</span></a>
      </nav>
      <button type="button" className="w-bell" aria-label="Avisos, 1 novo"><Icon name="bell" size={20} /><span aria-hidden="true">1</span></button>
    </header>
  );
}

/** Ofensiva como medidor de 7 segmentos (dias da semana), legível sem cor. */
function Gauge({ demo }: { demo: Demo }) {
  const p = demo.progress;
  const days = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  const lit = p.studiedToday ? 7 : 6;
  return (
    <div className="w-gauge">
      <ol aria-label={`Ofensiva de ${p.streak} dias, ${p.studiedToday ? 'hoje estudado' : 'hoje ainda não'}`}>
        {days.map((d, i) => <li key={i} className={i < lit ? 'on' : i === 6 ? 'today' : ''}><span aria-hidden="true">{d}</span></li>)}
      </ol>
      <p><b>{p.streak} dias</b> de ofensiva · recorde {p.best} · {p.freezes} proteções · {p.xp} XP</p>
    </div>
  );
}

function Home({ demo }: { demo: Demo }) {
  const p = demo.progress;
  return (
    <div className="w-app">
      <Header onHome={() => demo.actions.goTo('home')} />
      <main className="w-home">
        <section className="w-hero" aria-labelledby="w-hero-h">
          <div className="w-hero-text">
            <p className="w-label">Na bancada</p>
            <h1 id="w-hero-h">{pt(LESSON.title)}</h1>
            <p className="w-where">Exercício 5 de 5 · FizzBuzz · parado {LAST_SEEN}</p>
            <p className="w-diag">{p.studiedToday ? 'Diagnóstico: todos os testes passaram. Aula concluída.' : 'Diagnóstico do Zolack: o caso 15 imprime "Fizz". Revise a ordem das condições.'}</p>
            <button type="button" className="w-gold" onClick={demo.actions.open}>{p.studiedToday ? 'Abrir a aula' : 'Retomar o conserto'} <Icon name="arrow" size={20} /></button>
          </div>
          <Zolack3D view="full" alt="Zolack, mascote do CodeCK, de pé" className="w-hero-zolack" width={300} height={400} />
        </section>
        <Gauge demo={demo} />
        <section aria-labelledby="w-drawers" className="w-drawers">
          <h2 id="w-drawers">Gavetas de cursos</h2>
          <ul>
            <li><span className="w-plate">JS</span><span>JavaScript</span><b>{String(p.courseDone).padStart(2, '0')}/{p.courseTotal}</b></li>
            {LAB.otherCourses.map((c: any, i: number) => {
              const d = [5, 1, 0][i];
              return <li key={c.id}><span className="w-plate">{c.id === 'java' ? 'JV' : c.id === 'python' ? 'PY' : 'SQL'}</span><span>{pt(c.title)}</span><b>{String(d).padStart(2, '0')}/{c.lessons}</b></li>;
            })}
          </ul>
          <p className="w-review"><Icon name="review" size={18} /> {p.reviewsDue} peças para revisar hoje</p>
        </section>
      </main>
    </div>
  );
}

function Lesson({ demo }: { demo: Demo }) {
  const { state, actions, progress: p } = demo;
  const editor = useRef<LabEditorHandle>(null);
  const visorRef = useRef<HTMLDivElement>(null);
  const r = state.report;
  // No celular o visor fica abaixo do código: nos momentos de diagnóstico, rola até ele.
  useEffect(() => {
    if (['error', 'hint', 'done'].includes(state.moment) && containerWidth(visorRef.current) < 900) scrollWithin(visorRef.current, 12);
  }, [state.moment]);
  useEffect(() => { if (state.focusLine) editor.current?.jumpTo(state.focusLine); }, [state.focusSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () => actions.run(state.code);
  // O resultado mais recente manda: um erro novo aparece mesmo depois de a aula já ter sido concluída.
  const failing = !!r && r.status !== 'pass';
  const visorMode = failing ? (state.hintShown && !state.solved ? 'hint' : 'error') : state.solved ? 'done' : state.hintShown ? 'hint' : 'idle';
  return (
    <div className="w-app">
      <Header onHome={() => actions.goTo('home')} />
      <div className="w-lessonbar">
        <p><span className="w-label">{pt(LAB.module.title)} · aula 3</span> {pt(LESSON.title)}</p>
        <ol className="w-plates" aria-label={`${p.exercisesDone} de 5 exercícios concluídos`}>
          {EXERCISES.map((e, i) => <li key={e.id} className={i < p.exercisesDone ? 'done' : i === 4 ? 'current' : ''}><span aria-hidden="true">{i + 1}</span></li>)}
        </ol>
      </div>
      <div className="w-bench">
        <section className="w-work" aria-labelledby="w-ex">
          <div className="w-task">
            <p className="w-label">Exercício 5 · programa</p>
            <h1 id="w-ex">FizzBuzz</h1>
            <Text body={CODE_EXERCISE.prompt} />
          </div>
          <div className="w-editor">
            <LabEditor ref={editor} value={state.code} onChange={actions.setCode} theme="workshop" reviewLine={r?.reviewLine ?? null} label="Seu programa FizzBuzz" onRun={run} minHeight={320} />
          </div>
          <div className="w-actions">
            <button type="button" className="w-gold" onClick={run} disabled={state.running}><Icon name="play" size={18} /> {state.running ? 'Testando…' : 'Testar'}</button>
            {!state.hintShown && !state.solved && <button type="button" className="w-outline" onClick={actions.hint}><Icon name="hint" size={18} /> Pedir dica ao Zolack</button>}
            {state.hintShown && !state.solved && <button type="button" className="w-outline" onClick={actions.applyFix}><Icon name="wrench" size={18} /> Reordenar (demonstração)</button>}
          </div>
          {r && (
            <ul className="w-meters" aria-label="Testes">
              {r.tests.map((t, i) => <li key={i} className={t.pass ? 'pass' : 'fail'}><Icon name={t.pass ? 'check' : 'cross'} size={16} /> {i === 0 ? `entrada ${t.stdin.trim()}` : `oculto ${i}`}</li>)}
            </ul>
          )}
        </section>
        <aside className="w-rail" aria-label="Visor do Zolack">
          <div ref={visorRef} className={`w-visor w-visor-${visorMode}`} role="status" aria-live="polite">
            <div className="w-visor-screen">
              {visorMode === 'idle' && (<><p className="w-visor-title">Pronto para testar</p><p>Seu rascunho de {LAST_SEEN} está na bancada. Teste para ver o diagnóstico.</p></>)}
              {visorMode === 'error' && r && (<>
                <p className="w-visor-title">{r.title}</p>
                <p>{r.explanation}</p>
                {r.reviewLine && <button type="button" className="w-linkbtn" onClick={() => actions.focusLine(r.reviewLine!)}>Ir para a linha {r.reviewLine}, marcada em dourado</button>}
              </>)}
              {visorMode === 'hint' && (<>
                <p className="w-visor-title">Dica de depuração</p>
                <Text body={r?.hint || ''} />
                {r?.reviewLine && <button type="button" className="w-linkbtn" onClick={() => actions.focusLine(r.reviewLine!)}>Mostrar a linha {r.reviewLine}</button>}
              </>)}
              {visorMode === 'done' && (<>
                <p className="w-visor-title">Conserto aprovado</p>
                <p>Os três testes passaram. +{p.xpGained} XP e {p.streak} dias de ofensiva.</p>
              </>)}
            </div>
          </div>
          <Zolack3D view="bust" alt="" className="w-rail-zolack" width={240} height={216} />
          {state.solved && !failing && (
            <div className="w-progress">
              <p className="w-label">Progresso</p>
              <p><b>{p.moduleDone}/{p.moduleTotal}</b> aulas de {pt(LAB.module.title)} · <b>{p.courseDone}/{p.courseTotal}</b> no curso</p>
              <button type="button" className="w-gold">Próxima aula <Icon name="arrow" size={18} /></button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export function Oficina({ demo }: { demo: Demo }) {
  return <div className="p-workshop">{demo.state.screen === 'home' ? <Home demo={demo} /> : <Lesson demo={demo} />}</div>;
}
