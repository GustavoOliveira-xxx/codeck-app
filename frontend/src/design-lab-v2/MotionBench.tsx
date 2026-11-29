import { useState } from 'react';
import { Icon } from '../design-lab/icons';
import { Burst, EVENTS, LEVELS, motionAttrs, MotionContext, PressButton, RollingNumber, type Level, type Mix, type MotionEvent } from './motion';
import { StreakIcon } from './StreakIcon';

type Tokens = Record<MotionEvent, number>;

/** Uma coluna da comparação: a mesma interação, com um conjunto de intensidades. */
function Column({ title, sub, mix, t }: { title: string; sub: string; mix: Mix; t: Tokens }) {
  const [count, setCount] = useState(18);
  const [shown, setShown] = useState<'correct' | 'wrong' | null>(null);
  const [seen, setSeen] = useState<Tokens>(t);
  const [n, setN] = useState(0);
  // Cada token muda quando o botão de repetir é usado; a coluna remonta só a parte que anima.
  if (t !== seen) {
    if (t.celebrate !== seen.celebrate) setCount((c) => (c >= 30 ? 18 : c + 1));
    if (t.correct !== seen.correct) { setShown('correct'); setN((x) => x + 1); }
    if (t.wrong !== seen.wrong) { setShown('wrong'); setN((x) => x + 1); }
    setSeen(t);
  }
  const wrongKey = `w${t.wrong}`;
  const feedback = shown;
  return (
    <MotionContext.Provider value={mix}>
      <div className="v2 mb-col" {...motionAttrs(mix)}>
        <p className="mb-title">{title}</p>
        <p className="mb-sub">{sub}</p>
        <div className="mb-scene">
          <fieldset className={`fo mb-opts${feedback === 'wrong' ? ' gaze' : ''}`} key={feedback === 'wrong' ? `${wrongKey}${n}` : 'n'}>
            <legend className="fo-legend">Correção {feedback === 'wrong' ? <span className="fix-tag"><Icon name="arrow" size={14} /> Corrija aqui</span> : null}</legend>
            <label className="fo-opt" data-picked="" data-verdict={feedback === 'wrong' ? 'bad' : feedback === 'correct' ? 'ok' : undefined}>
              <input type="radio" defaultChecked name={`mb-${title}`} />
              <span className="fo-key" aria-hidden="true">B</span><span className="fo-text">Trocar <code>&lt;title&gt;</code> por <code>&lt;h2&gt;</code></span>
            </label>
          </fieldset>
          <PressButton tone="primary" wide demoPress={t.press} onClick={() => { setShown((x) => (x === 'wrong' ? 'correct' : 'wrong')); setN((x) => x + 1); }}>Verificar</PressButton>
          <div className="mb-fb-slot">
            {feedback && (
              <div className={`fb fb-${feedback === 'correct' ? 'ok' : 'bad'}`} key={`${feedback}${n}`} data-level={feedback === 'correct' ? mix.correct : mix.wrong} role="status">
                {feedback === 'correct' && mix.correct === 'exagerado' && <Burst count={12} spread={0.6} />}
                <div className="fb-row">
                  <span className="fb-badge"><Icon name={feedback === 'correct' ? 'check' : 'cross'} size={22} /></span>
                  <div className="fb-text"><p className="fb-title">{feedback === 'correct' ? 'Correto!' : 'Ainda não'}</p></div>
                </div>
              </div>
            )}
          </div>
          <div className="mb-celebrate lc" data-step="3" key={`c${t.celebrate}`}>
            <div className="lc-seal mb-seal">
              {t.celebrate > 0 && mix.celebrate === 'exagerado' && <Burst count={22} spread={0.9} />}
              <span className="lc-ring"><Icon name="check" size={30} /></span>
            </div>
            <div className="lc-stat lc-streak" data-on="">
              <StreakIcon state="active" size={30} />
              <span><strong><RollingNumber value={count} /> dias</strong><small>{mix.celebrate === 'reduzido' ? `Agora ${count} dias` : 'ofensiva'}</small></span>
            </div>
          </div>
        </div>
      </div>
    </MotionContext.Provider>
  );
}

const ALL = (l: Level): Mix => ({ press: l, correct: l, wrong: l, celebrate: l });

export function MotionBench({ mix, setMix }: { mix: Mix; setMix: (m: Mix) => void }) {
  const [t, setT] = useState<Tokens>({ press: 0, correct: 0, wrong: 0, celebrate: 0 });
  const fire = (k: MotionEvent) => setT((x) => ({ ...x, [k]: Math.max(x.press, x.correct, x.wrong, x.celebrate) + 1 }));
  const sequence = () => {
    fire('press');
    setTimeout(() => fire('wrong'), 450);
    setTimeout(() => fire('press'), 1700);
    setTimeout(() => fire('correct'), 2150);
    setTimeout(() => fire('celebrate'), 3200);
  };
  return (
    <section className="lab-sec" aria-labelledby="mb-h" id="movimento">
      <h2 id="mb-h">Movimento: a mesma interação em intensidades diferentes</h2>
      <p className="lab-lead">As colunas tocam juntas. Aperte os botões "Verificar" com o dedo, o mouse ou o teclado (Espaço ou Enter), ou use os controles para repetir cada evento. A última coluna é a sua combinação, a mesma aplicada à prévia acima.</p>
      <div className="mb-replay" role="group" aria-label="Repetir evento nas quatro colunas">
        <button type="button" className="lab-btn" onClick={() => fire('press')}><Icon name="reset" size={16} /> Clique</button>
        <button type="button" className="lab-btn" onClick={() => fire('correct')}><Icon name="check" size={16} /> Acerto</button>
        <button type="button" className="lab-btn" onClick={() => fire('wrong')}><Icon name="cross" size={16} /> Erro</button>
        <button type="button" className="lab-btn" onClick={() => fire('celebrate')}><Icon name="star" size={16} /> Comemoração</button>
        <button type="button" className="lab-btn lab-btn-strong" onClick={sequence}><Icon name="play" size={16} /> Tocar a sequência</button>
      </div>
      <div className="mb-grid">
        <Column title="Expressivo" sub="Antecipação e impulso curtos" mix={ALL('expressivo')} t={t} />
        <Column title="Exagerado" sub="Compressão, quiques e confete" mix={ALL('exagerado')} t={t} />
        <Column title="Reduzido" sub="Sem deslocamento; texto, ícone e estado" mix={ALL('reduzido')} t={t} />
        <Column title="Sua combinação" sub={EVENTS.map((e) => `${e.label.toLowerCase()} ${mix[e.id]}`).join(' · ')} mix={mix} t={t} />
      </div>
      <MixTable mix={mix} setMix={setMix} />
    </section>
  );
}

/** Tabela de escolha por evento: cada linha escolhe a intensidade de um evento, com a descrição do que muda. */
export function MixTable({ mix, setMix, compact = false }: { mix: Mix; setMix: (m: Mix) => void; compact?: boolean }) {
  return (
    <div className={`mix${compact ? ' mix-compact' : ''}`}>
      {EVENTS.map((e) => (
        <fieldset key={e.id} className="mix-row">
          <legend>{e.label}</legend>
          <div className="mix-opts">
            {LEVELS.map((l) => (
              <label key={l.id} className="mix-opt">
                <input type="radio" name={`mix-${compact ? 'c' : 'f'}-${e.id}`} checked={mix[e.id] === l.id} onChange={() => setMix({ ...mix, [e.id]: l.id })} />
                <span>{l.label}</span>
              </label>
            ))}
          </div>
          {!compact && <p className="mix-detail">{e.detail[mix[e.id]]}</p>}
        </fieldset>
      ))}
    </div>
  );
}
