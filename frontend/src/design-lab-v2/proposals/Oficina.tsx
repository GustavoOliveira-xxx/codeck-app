import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../design-lab/icons';
import { EXERCISES, pt, type Demo } from '../engine';
import { inline } from '../text';
import { ActionBar, Bell, CodeLines, FixOptions, HINT, Inline, LessonComplete, NavLinks, StreakChip, StreakPanel, StreakResume, useRetryFocus, ZGif } from '../ui';
import './workshop.css';

function Top({ demo }: { demo: Demo }) {
  return (
    <header className="o-top">
      <button type="button" className="o-brand" onClick={demo.actions.home}><span className="o-hex" aria-hidden="true" />CODECK <span>oficina</span></button>
      <NavLinks onHome={demo.actions.home} className="o-nav" />
      <div className="o-tools"><StreakChip demo={demo} /><Bell /></div>
    </header>
  );
}

/** Visor do Zolack: a mesma tela do peito do personagem, usada para mostrar a pista de depuração. */
function Visor({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  const c = s.check;
  let mode = 'pronto', title = 'Varredura pronta', body: ReactNode = 'Toque na linha suspeita e escolha a correção. Eu acompanho daqui.';
  if (s.solved) { mode = 'ok'; title = 'Peça encaixada'; body = 'O title voltou para o head. Documento válido.'; }
  else if (s.hintShown) { mode = 'pista'; title = 'Pista de depuração'; body = <Inline text={HINT()} />; }
  else if (c && !c.ok) { mode = 'erro'; title = c.lineOk ? 'Linha confirmada, correção recusada' : 'Linha fora do alvo'; body = <Inline text={c.body} />; }
  const showScan = s.hintShown && !s.solved;
  return (
    <section className="o-visor" data-mode={mode} aria-label="Visor do Zolack" aria-live="polite">
      <div className="o-visor-frame">
        <span className="o-rivet r1" aria-hidden="true" /><span className="o-rivet r2" aria-hidden="true" /><span className="o-rivet r3" aria-hidden="true" /><span className="o-rivet r4" aria-hidden="true" />
        <div className="o-screen">
          <p className="o-screen-k"><Icon name={mode === 'ok' ? 'check' : mode === 'erro' ? 'cross' : mode === 'pista' ? 'hint' : 'eye'} size={16} /> {title}</p>
          <p className="o-screen-b">{body}</p>
          {showScan && (
            <div className="o-map" aria-label="Mapa do documento">
              <span className="o-map-part"><b>head</b> 1 metadado</span>
              <span className="o-map-part o-map-hot"><b>body</b> 2 elementos · 1 deles costuma morar no head</span>
            </div>
          )}
        </div>
      </div>
      <div className="o-visor-z">{s.hintShown && !s.solved ? zolack('hint') : <ZGif move={s.solved ? 'heart' : c && !c.ok ? 'think' : 'idle'} size={84} decorative still={!c && !s.solved} />}</div>
    </section>
  );
}

function Home({ demo }: { demo: Demo }) {
  return (
    <main className="o-home">
      <div className="o-greet">
        <ZGif move="wave" size={120} />
        <div className="o-bubble"><p className="o-bubble-k">Zolack</p><p>Falta uma peça na aula de estrutura. Vamos fechar o dia?</p></div>
      </div>
      <StreakResume demo={demo} variant="oficina" />
    </main>
  );
}

function Lesson({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  const root = useRef<HTMLDivElement>(null);
  const consoleRef = useRef<HTMLDivElement>(null);
  const [band, setBand] = useState<{ top: number; height: number } | null>(null);
  useRetryFocus(root, s);
  // A pista marca a região do body (linhas 6 a 9), não a linha exata: o estudante ainda precisa encontrar o erro.
  useLayoutEffect(() => {
    const box = consoleRef.current;
    if (!box) return;
    const measure = () => {
      const lines = box.querySelectorAll<HTMLElement>('.cl-line');
      if (lines.length < 9) return;
      const b = box.getBoundingClientRect(), a = lines[5].getBoundingClientRect(), z = lines[8].getBoundingClientRect();
      const k = b.width / box.offsetWidth || 1;
      setBand({ top: (a.top - b.top) / k, height: (z.bottom - a.top) / k });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [s.screen, s.hintShown]);
  if (s.screen === 'complete') return <main className="o-scroll o-done"><LessonComplete demo={demo} variant="oficina" zolack={(k) => zolack(k)} /></main>;
  return (
    <div className="o-lesson" ref={root}>
      <div className="o-scroll">
        <div className="o-work">
          <div className="o-brief">
            <p className="o-k">Missão 5 de 5 · depuração</p>
            <p className="o-prompt">{inline(pt(EXERCISES[4].prompt))}</p>
          </div>
          <div ref={consoleRef} className={`o-console${s.hintShown && !s.solved ? ' is-scanning' : ''}`} style={band ? { '--band-top': `${band.top}px`, '--band-h': `${band.height}px` } as React.CSSProperties : undefined}>
            <span className="o-scanbar" aria-hidden="true" />
            <span className="o-bracket" aria-hidden="true" />
            <CodeLines demo={demo} className="o-code" />
          </div>
          <Visor demo={demo} zolack={zolack} />
          <FixOptions demo={demo} className="o-opts" />
        </div>
      </div>
      <div className="o-bar"><ActionBar demo={demo} className="o-ab" hintLabel="Pedir pista" /></div>
    </div>
  );
}

export function Oficina({ demo, zolack }: { demo: Demo; zolack: (k: 'milestone' | 'lesson' | 'hint') => ReactNode }) {
  const { state: s } = demo;
  return (
    <div className="v2 p-oficina">
      <Top demo={demo} />
      {s.screen === 'home' ? <div className="o-scroll"><Home demo={demo} /></div> : <Lesson demo={demo} zolack={zolack} />}
      <StreakPanel demo={demo} />
    </div>
  );
}
