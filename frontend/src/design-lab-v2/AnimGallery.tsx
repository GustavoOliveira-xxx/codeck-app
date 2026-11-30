import { useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '../design-lab/icons';
import { Celebration, CorrectDecor, CrawlingBug, ProgressBar, StreakFlourish, StreakNumber, XpNumber } from './effects';
import { animAttrs, AnimContext, CATALOG, LEVELS, PressButton, SPEEDS, Typewriter, type Anim, type AnimEvent } from './motion';
import { StreakIcon } from './StreakIcon';
import { ZGif } from './ui';

/** Demonstração de um evento, montada de novo a cada repetição (n). */
function Demo({ ev, n, style }: { ev: AnimEvent; n: number; style: string }): ReactNode {
  switch (ev) {
    case 'press': return <div className="ag-center"><PressButton tone="primary" demoPress={n}>Verificar</PressButton></div>;
    case 'select': return (
      <div className="fo ag-opts">
        <label className="fo-opt" data-picked={n % 2 ? '' : undefined} key={`a${n}`}><input type="radio" readOnly checked={n % 2 === 1} tabIndex={-1} /><span className="fo-key">A</span><span className="fo-text">Mover o title para o head</span></label>
        <label className="fo-opt" data-picked={n % 2 ? undefined : ''} key={`b${n}`}><input type="radio" readOnly checked={n % 2 === 0} tabIndex={-1} /><span className="fo-key">B</span><span className="fo-text">Trocar por h2</span></label>
      </div>
    );
    case 'correct': return (
      <div className="fb fb-ok ag-fb" key={n}>
        <CorrectDecor />
        <div className="fb-row"><span className="fb-badge"><Icon name="check" size={22} /></span><div className="fb-text"><p className="fb-title">Correto!</p></div></div>
      </div>
    );
    case 'wrong': return (
      <fieldset className="fo gaze ag-opts" key={n}>
        <legend className="fo-legend">Correção <span className="fix-tag"><Icon name="arrow" size={14} /> Corrija aqui</span></legend>
        <CrawlingBug />
        <label className="fo-opt" data-picked="" data-verdict="bad"><input type="radio" readOnly checked tabIndex={-1} /><span className="fo-key">B</span><span className="fo-text">Trocar <code>&lt;title&gt;</code> por <code>&lt;h2&gt;</code></span><Icon name="cross" size={16} /></label>
      </fieldset>
    );
    case 'hint': return (
      <aside className="hint ag-hint" key={n}>
        <div><p className="hint-k"><Icon name="hint" size={16} /> Dica</p><p>{style === 'digitacao' ? <Typewriter text="Procure o elemento que descreve a página." /> : 'Procure o elemento que descreve a página.'}</p></div>
      </aside>
    );
    case 'progress': return <div className="ag-col" key={n}><span className="ag-k">Estrutura: 2 de 3 aulas</span><ProgressBar value={2} total={3} label="2 de 3 aulas" /></div>;
    case 'xp': return <div className="ag-center ag-big" key={n}><Icon name="star" size={24} /> <XpNumber value={15} run /></div>;
    case 'streak': return (
      <div className="lc-stat lc-streak ag-streak" data-on="" key={n}>
        <StreakFlourish on={n > 0} />
        <StreakIcon state="active" size={36} />
        <span><strong><StreakNumber value={18 + (n % 12)} /> dias</strong><small>dia garantido</small></span>
      </div>
    );
    case 'celebrate': return (
      <div className="ag-celebrate" key={n}>
        <Celebration run={n > 0} />
        <span className="lc-ring"><Icon name="check" size={30} /></span>
        <p>Aula concluída</p>
      </div>
    );
    case 'transition': return (
      <div className="ag-screen" key={n}>
        <div className="scr"><div className={`ag-mock ${n % 2 ? 'is-b' : ''}`}><b>{n % 2 ? 'Aula' : 'Aprender'}</b><i /><i /><i /></div></div>
      </div>
    );
    case 'enter': return (
      <div className="fo ag-opts sr-body" key={n}>
        {['Linha do código', 'Correção', 'Verificar'].map((t, i) => <label key={t} className="fo-opt"><span className="fo-key">{i + 1}</span><span className="fo-text">{t}</span></label>)}
      </div>
    );
    case 'mascot': return <div className="ag-center" key={n}><ZGif move="wave" size={96} decorative /></div>;
  }
}

function Card({ ev, anim, setStyle, n, replay }: { ev: (typeof CATALOG)[number]; anim: Anim; setStyle: (id: string) => void; n: number; replay: () => void }) {
  const attrs = animAttrs(anim);
  const chosen = anim.s[ev.id];
  return (
    <article className="ag-card">
      <header className="ag-head">
        <h3>{ev.label}</h3>
        <p>{ev.where}</p>
      </header>
      <AnimContext.Provider value={anim}>
        <div className="v2 ag-stage" {...attrs} style={{ ...(attrs.style as CSSProperties) }}>
          <Demo ev={ev.id} n={n} style={chosen} />
        </div>
      </AnimContext.Provider>
      <div className="ag-styles" role="radiogroup" aria-label={`Estilo de ${ev.label.toLowerCase()}`}>
        {ev.styles.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={chosen === s.id} className="ag-chip" onClick={() => { setStyle(s.id); replay(); }} title={s.detail}>
            {s.label}{s.code && <span className="ag-code" aria-label="tema de programação">{'</>'}</span>}
          </button>
        ))}
      </div>
      <p className="ag-detail">{anim.reduced ? 'Movimento reduzido: sem deslocamento, o estado aparece pronto com texto e ícone.' : ev.styles.find((s) => s.id === chosen)?.detail}</p>
      <button type="button" className="lab-btn ag-replay" onClick={replay}><Icon name="reset" size={16} /> Repetir</button>
    </article>
  );
}

export function AnimGallery({ anim, setAnim }: { anim: Anim; setAnim: (a: Anim) => void }) {
  const [tok, setTok] = useState<Record<string, number>>({});
  const fire = (id: string) => setTok((t) => ({ ...t, [id]: (t[id] ?? 0) + 1 }));
  const fireAll = () => CATALOG.forEach((c, i) => setTimeout(() => fire(c.id), i * 160));
  const random = () => {
    const s = { ...anim.s };
    for (const c of CATALOG) s[c.id] = c.styles[Math.floor(Math.random() * c.styles.length)].id;
    setAnim({ ...anim, s, reduced: false });
    setTimeout(fireAll, 50);
  };
  return (
    <div className="ag">
      <div className="ag-globals">
        <fieldset className="seg"><legend>Intensidade</legend>
          {LEVELS.map((l) => <label key={l.id} title={l.detail}><input type="radio" name="ag-level" checked={anim.level === l.id && !anim.reduced} onChange={() => { setAnim({ ...anim, level: l.id, reduced: false }); setTimeout(fireAll, 30); }} /><span>{l.label}</span></label>)}
        </fieldset>
        <fieldset className="seg"><legend>Velocidade</legend>
          {SPEEDS.map((sp) => <label key={sp.id}><input type="radio" name="ag-speed" checked={anim.speed === sp.id} onChange={() => setAnim({ ...anim, speed: sp.id })} /><span>{sp.label}</span></label>)}
        </fieldset>
        <label className="lab-toggle"><input type="checkbox" checked={anim.reduced} onChange={(e) => setAnim({ ...anim, reduced: e.target.checked })} /> Movimento reduzido</label>
        <button type="button" className="lab-btn lab-btn-strong" onClick={fireAll}><Icon name="play" size={16} /> Tocar todas</button>
        <button type="button" className="lab-btn" onClick={random}><Icon name="star" size={16} /> Surpreenda-me</button>
      </div>
      <div className="ag-grid">
        {CATALOG.map((ev) => (
          <Card key={ev.id} ev={ev} anim={anim} n={tok[ev.id] ?? 0} replay={() => fire(ev.id)}
            setStyle={(id) => setAnim({ ...anim, s: { ...anim.s, [ev.id]: id }, reduced: false })} />
        ))}
      </div>
    </div>
  );
}
