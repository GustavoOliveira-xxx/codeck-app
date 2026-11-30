import { useRef, type ReactNode } from 'react';
import { EXERCISES, LAB, LESSON, pt, type Demo } from '../engine';
import { inline } from '../text';
import { ActionBar, Bell, CodeLines, FixOptions, HINT, Inline, LessonComplete, StreakPanel, todayState, useRetryFocus } from '../ui';
import { StreakIcon } from '../StreakIcon';
import './terminal.css';

type ZFn = (k: 'milestone' | 'lesson' | 'hint') => ReactNode;

const CMDS = [
  { cmd: 'aprender', label: 'Aprender' },
  { cmd: 'praticar', label: 'Praticar' },
  { cmd: 'lab', label: 'Laboratório' },
  { cmd: 'perfil', label: 'Perfil' },
];

function Prompt({ path = '~', children }: { path?: string; children?: ReactNode }) {
  return <span className="tm-prompt"><span className="tm-user">aluno@codeck</span>:<span className="tm-path">{path}</span>$ {children}</span>;
}

function Top({ demo }: { demo: Demo }) {
  const { state: s, streak: st, actions } = demo;
  const ts = todayState(s, st);
  const done = st.studiedToday && s.pendingStreak === null;
  return (
    <header className="tm-top">
      <p className="tm-title" aria-hidden="true"><span className="tm-dot r" /><span className="tm-dot y" /><span className="tm-dot g" /> codeck: zsh</p>
      <nav aria-label="Navegação principal" className="tm-nav">
        {CMDS.map((c, i) => (
          <a key={c.cmd} href="#" aria-current={i === 0 ? 'page' : undefined} aria-label={c.label} onClick={(e) => { e.preventDefault(); if (!i) actions.home(); }}>
            <span aria-hidden="true">./</span>{c.cmd}
          </a>
        ))}
      </nav>
      <div className="tm-tools">
        <button type="button" className="tm-streak" data-state={ts} onClick={() => actions.panel(true)}
          aria-label={`Ofensiva: ${s.shownStreak} dias. ${done ? 'Hoje garantido' : 'Hoje pendente'}. Abrir histórico`}>
          <StreakIcon state={ts} size={18} /> <span className="tm-streak-n">{s.shownStreak}d</span>
        </button>
        <Bell />
      </div>
    </header>
  );
}

function Home({ demo }: { demo: Demo }) {
  const { state: s, streak: st, actions } = demo;
  const done = st.studiedToday && s.pendingStreak === null;
  const ts = todayState(s, st);
  return (
    <main className="tm-home">
      <p className="tm-motd">CodeCK 1.0 · sessão iniciada · {LAB.modules.length} módulos de HTML carregados</p>
      <section className="tm-box" aria-labelledby="tm-streak-h">
        <p className="tm-line"><Prompt>streak --hoje</Prompt></p>
        <h2 id="tm-streak-h" className="sr-only">Ofensiva</h2>
        <button type="button" className="tm-streak-out" data-state={ts} onClick={() => actions.panel(true)}
          aria-label={`${s.shownStreak} dias seguidos. ${done ? 'Hoje garantido' : 'Hoje pendente'}. Ver histórico, recorde e proteções`}>
          <StreakIcon state={ts} size={44} />
          <span className="tm-big">{s.shownStreak}</span>
          <span className="tm-kv">
            <span>dias seguidos</span>
            <span className={done ? 'tm-ok' : 'tm-warn'}>{done ? '[ok] hoje garantido' : '[pendente] hoje ainda não conta'}</span>
            {s.notice && <span className="tm-info">[info] {s.notice}</span>}
          </span>
        </button>
      </section>
      <section className="tm-box" aria-labelledby="tm-resume-h">
        <p className="tm-line"><Prompt>retomar --ultima</Prompt></p>
        <h2 id="tm-resume-h" className="tm-h">{pt(LESSON.title)}</h2>
        <p className="tm-dim">html/estrutura · exercício {s.solved ? '5 concluído' : '5 de 5'} · depuração</p>
        <button type="button" className="tm-run" onClick={actions.open}>
          <span aria-hidden="true">&gt;</span> {done ? 'abrir a aula' : 'continuar aula'} <span className="tm-key" aria-hidden="true">Enter</span>
        </button>
      </section>
      <section className="tm-box" aria-labelledby="tm-ls-h">
        <p className="tm-line"><Prompt>ls modulos/</Prompt></p>
        <h2 id="tm-ls-h" className="sr-only">Módulos</h2>
        <ul className="tm-ls">
          {LAB.modules.map((m: any, i: number) => (
            <li key={m.id}><span className="tm-perm">{i === 0 ? 'drwx' : 'dr--'}</span> <span className="tm-dir">{pt(m.title).toLowerCase()}/</span> <span className="tm-dim">{i === 0 ? `0/${m.lessons} aulas` : `${m.lessons} aulas`}</span></li>
          ))}
        </ul>
        <p className="tm-line"><Prompt><span className="tm-cursor" aria-hidden="true" /></Prompt></p>
      </section>
    </main>
  );
}

/** Saída do validador como linhas de log, coladas ao código. */
function Log({ demo }: { demo: Demo }) {
  const { state: s } = demo;
  const c = s.check;
  const lines: { tag: string; cls: string; text: ReactNode }[] = [{ tag: 'info', cls: 'tm-info', text: 'validando receitas.html (10 linhas)' }];
  if (s.solved) lines.push({ tag: 'ok', cls: 'tm-ok', text: 'documento válido: title dentro de head' });
  else lines.push({ tag: 'erro', cls: 'tm-err', text: '1 erro de estrutura no documento' });
  if (c && !c.ok) lines.push({ tag: c.lineOk ? 'ok' : 'falha', cls: c.lineOk ? 'tm-ok' : 'tm-err', text: c.lineOk ? `linha ${s.line} confirmada` : `linha ${s.line} não é a do erro` }, { tag: 'falha', cls: 'tm-err', text: c.optionOk ? 'correção aceita' : 'correção recusada' });
  if (s.hintShown && !s.solved) lines.push({ tag: 'dica', cls: 'tm-warn', text: <Inline text={HINT()} /> });
  return (
    <section className="tm-log" aria-label="Saída do validador">
      <p className="tm-line"><Prompt path="~/html">validar receitas.html</Prompt></p>
      {lines.map((l, i) => <p key={i} className="tm-logline"><span className={l.cls}>[{l.tag}]</span> {l.text}</p>)}
    </section>
  );
}

function Lesson({ demo, zolack }: { demo: Demo; zolack: ZFn }) {
  const { state: s } = demo;
  const root = useRef<HTMLDivElement>(null);
  useRetryFocus(root, s);
  if (s.screen === 'complete') return <main className="tm-scroll tm-done"><LessonComplete demo={demo} variant="terminal" zolack={(k) => zolack(k)} /></main>;
  return (
    <div className="tm-lesson" ref={root}>
      <div className="tm-scroll" tabIndex={0} role="region" aria-label="Exercício">
        <div className="tm-work">
          <div className="tm-brief">
            <p className="tm-line"><Prompt path="~/html">cat exercicio-5.md</Prompt></p>
            <p className="tm-prompt-text">{inline(pt(EXERCISES[4].prompt))}</p>
          </div>
          <div className="tm-editor">
            <p className="tm-file">receitas.html · vim · modo seleção</p>
            <CodeLines demo={demo} className="tm-code" />
          </div>
          <Log demo={demo} />
          <FixOptions demo={demo} className="tm-opts" />
        </div>
      </div>
      <div className="tm-bar"><ActionBar demo={demo} className="tm-ab" hintLabel="--dica" /></div>
    </div>
  );
}

/** Terminal: console monoespaçado, comandos como navegação e o validador falando em linhas de log. */
export function Terminal({ demo, zolack }: { demo: Demo; zolack: ZFn }) {
  const { state: s } = demo;
  return (
    <div className="v2 p-terminal">
      <Top demo={demo} />
      {s.screen === 'home' ? <div className="tm-scroll"><Home demo={demo} /></div> : <Lesson demo={demo} zolack={zolack} />}
      <StreakPanel demo={demo} />
    </div>
  );
}
