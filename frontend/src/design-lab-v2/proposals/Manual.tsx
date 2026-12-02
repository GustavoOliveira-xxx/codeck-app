import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../../design-lab/icons';
import { EXERCISES, LAB, LESSON, pt, type Demo } from '../engine';
import { ActionBar, Bell, CodeLines, FixOptions, HintBox, LessonComplete, StreakChip, StreakPanel, StreakResume, useRetryFocus, ZSpot } from '../ui';
import { analogyBlock, codeBlock, inline, Md, SKELETON_NOTES, textBlocks, tipBlock } from '../text';
import { scrollIntoContainer } from '../ui';
import './manual.css';

const TYPE: Record<string, string> = { multiple_choice: 'Escolha', match: 'Associação', fill_blank: 'Lacunas', order: 'Ordenar linhas', debug: 'Depuração' };

function Top({ demo }: { demo: Demo }) {
  return (
    <header className="m-top">
      <button type="button" className="m-word" onClick={demo.actions.home} aria-label="CodeCK caderno"><img src={`${import.meta.env.BASE_URL}brand/codeck-arena.svg`} alt="" width={300} height={120} /><em aria-hidden="true">caderno</em></button>
      <nav aria-label="Navegação principal" className="m-nav">
        {['Aprender', 'Praticar', 'Laboratório', 'Perfil'].map((n, i) => (
          <a key={n} href="#" aria-current={i === 0 ? 'page' : undefined} onClick={(e) => { e.preventDefault(); if (!i) demo.actions.home(); }}>{n}</a>
        ))}
      </nav>
      <div className="m-tools"><StreakChip demo={demo} /><Bell /></div>
    </header>
  );
}

function Home({ demo }: { demo: Demo }) {
  return (
    <main className="m-home">
      <div className="m-home-top"><p className="m-kicker">Continue a leitura</p><ZSpot spot="home" /></div>
      <StreakResume demo={demo} variant="manual" />
      <section className="m-books" aria-labelledby="m-books-h">
        <h2 id="m-books-h">Caderno de HTML</h2>
        <ol className="m-leaders">
          {LAB.modules.map((m: any, i: number) => (
            <li key={m.id}><span>{i + 1}. {pt(m.title)}</span><i aria-hidden="true" /><span>{i === 0 ? `0 de ${m.lessons}` : `${m.lessons} aulas`}</span></li>
          ))}
        </ol>
        <p className="m-review"><Icon name="review" size={18} /> 6 exercícios para revisar hoje. <a href="#" onClick={(e) => e.preventDefault()}>Abrir revisão</a></p>
      </section>
    </main>
  );
}

function Annotated() {
  const lines = String(codeBlock().code).split('\n');
  const notes = Object.entries(SKELETON_NOTES);
  const order = Object.keys(SKELETON_NOTES).map(Number);
  return (
    <figure className="m-ann">
      <pre tabIndex={0} aria-label="Esqueleto anotado"><code>{lines.map((l, i) => {
        const k = order.indexOf(i + 1);
        return <span key={i} className="m-ann-l"><span className="m-ann-n" aria-hidden="true">{i + 1}</span>{l}{k >= 0 && <sup className="m-call">{k + 1}</sup>}{'\n'}</span>;
      })}</code></pre>
      <ol className="m-ann-notes" aria-label="Anotações">{notes.map(([, t], i) => <li key={i} value={i + 1}>{t}</li>)}</ol>
      <figcaption>{pt(codeBlock().caption)}</figcaption>
    </figure>
  );
}

function Lesson({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  const root = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const ex = useRef<HTMLElement>(null);
  useRetryFocus(root, s);
  useEffect(() => {
    if (s.moment === 'resume' && mark.current) scrollIntoContainer(mark.current, 12);
    if ((s.moment === 'hint' || s.moment === 'correct') && ex.current) scrollIntoContainer(ex.current, 12);
  }, [s.moment]);
  const sections = [['m-s1', 'O esqueleto'], ['m-s2', 'Exemplo anotado'], ['m-s3', 'O que vai no head'], ['m-s4', 'Exercícios']];
  const go = (id: string) => {
    const el = root.current?.querySelector<HTMLElement>(`#${id}`);
    if (el) { scrollIntoContainer(el, 12); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }
  };
  if (s.screen === 'complete') {
    return <main className="m-lesson m-done" ref={root}><LessonComplete demo={demo} variant="manual" zolack={(k) => zolack(k)} /></main>;
  }
  const [t1, t2] = textBlocks();
  return (
    <div className="m-lesson" ref={root}>
      <aside className="m-index" aria-label="Sumário da aula">
        <p className="m-kicker">Sumário</p>
        <ol>
          {sections.map(([id, label], i) => <li key={id}><a href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}><span>{i + 1}</span>{label}</a></li>)}
          <li className="m-index-mark"><a href="#m-mark" onClick={(e) => { e.preventDefault(); go('m-mark'); }}><Icon name="bookmark" size={16} /> {s.solved ? 'Concluída' : 'Onde parei: 4.5'}</a></li>
        </ol>
        <div className="m-rule" role="img" aria-label={`${s.solved ? 5 : 4} de 5 exercícios`}>{EXERCISES.map((e, i) => <span key={e.id} className={i < (s.solved ? 5 : 4) ? 'on' : ''} />)}</div>
      </aside>
      <div className="m-scroll">
        <article className="m-article">
          <details className="m-index-mobile"><summary><Icon name="list" size={16} /> Sumário · onde parei: 4.5</summary>
            <ol>{sections.map(([id, label], i) => <li key={id}><a href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}>{i + 1}. {label}</a></li>)}</ol>
          </details>
          <p className="m-kicker">HTML · {pt(LAB.module.title)} · aula 1 de 3</p>
          <h1>{pt(LESSON.title)}</h1>
          <p className="m-dek">{inline(pt(LESSON.objective))}</p>
          <h2 id="m-s1"><span>1</span> O esqueleto</h2>
          <Md body={t1.body} className="m-prose" />
          <h2 id="m-s2"><span>2</span> Exemplo anotado</h2>
          <Annotated />
          <h2 id="m-s3"><span>3</span> O que vai no head</h2>
          <Md body={t2.body} className="m-prose" />
          <aside className="m-margin-note"><p className="m-kicker">Analogia</p><Md body={analogyBlock().body} /></aside>
          <aside className="m-margin-note m-tip"><p className="m-kicker">Nota</p><Md body={tipBlock().body} /></aside>
          <h2 id="m-s4"><span>4</span> Exercícios</h2>
          <ol className="m-solved">
            {EXERCISES.slice(0, 4).map((e, i) => <li key={e.id}><Icon name="check" size={16} /> 4.{i + 1} {TYPE[e.type]} <span>resolvido</span></li>)}
          </ol>
          <div className="m-mark" id="m-mark" ref={mark}>
            <span className="m-ribbon" aria-hidden="true" />
            <p><strong>{s.solved ? 'Marca de leitura movida' : 'Você parou aqui'}</strong> · {s.solved ? 'exercício resolvido agora' : 'ontem, 21:40'}</p>
          </div>
          <section className="m-ex" aria-labelledby="m-ex5" ref={ex}>
            <h3 id="m-ex5">4.5 Depuração</h3>
            <p className="m-prompt">{inline(pt(EXERCISES[4].prompt))}</p>
            <CodeLines demo={demo} className="m-code" />
            <FixOptions demo={demo} className="m-opts" />
            <HintBox demo={demo} className="m-hint" />
          </section>
        </article>
        <div className="m-bar"><ActionBar demo={demo} className="m-ab" hintLabel="Ver dica" /></div>
      </div>
    </div>
  );
}

export function Manual({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  return (
    <div className="v2 p-manual">
      <Top demo={demo} />
      {s.screen === 'home' ? <div className="m-scroll m-scroll-home"><Home demo={demo} /></div> : <Lesson demo={demo} zolack={zolack} />}
      <StreakPanel demo={demo} />
    </div>
  );
}
