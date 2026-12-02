import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/newsreader/latin-400-italic.css';
import '@fontsource/newsreader/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-700.css';
import { Icon } from '../design-lab/icons';
import { MOMENTS, useDemo, type Demo, type Moment } from './engine';
import { animAttrs, AnimContext, CATALOG, LEVELS, prefersReducedMotion } from './motion';
import { AnimGallery } from './AnimGallery';
import { StreakSim } from './StreakSim';
import { Manual } from './proposals/Manual';
import { Bancada } from './proposals/Bancada';
import { Oficina } from './proposals/Oficina';
import { Trilha } from './proposals/Trilha';
import { Terminal } from './proposals/Terminal';
import { Arcade } from './proposals/Arcade';
import { AnimatedBackground, BackgroundPreview, BACKGROUNDS, type BgKind, type BgPulse } from './backgrounds/Backgrounds';
import { BUTTON_STYLES, CORNERS, NEW_PROPOSALS, PALETTES, TEXT_SIZES } from './options';
import { PressButton } from './motion';
import { SCENARIOS } from './streak';
import { DEFAULT_STUDIO, PRESETS, readHash, studioParams, type Device, type ProposalId, type Studio, type Tab } from './studio-state';
import { ZolackLabContext, ZSpot } from './ui';
import { ZolackGifs } from './zolack/ZolackGifs';
import { Z_SPOTS, zOption } from './zolack/spots';
import './base.css';
import './motion-catalog.css';
import './options.css';
import './lab.css';

type ZFn = (k: 'milestone' | 'lesson' | 'hint') => ReactNode;
type PDef = { id: ProposalId; name: string; mark: string; best: string; tradeoff: string; render: (d: Demo, z: ZFn) => ReactNode };

const BASE_PROPOSALS: PDef[] = [
  { id: 'manual', name: 'Manual de campo', mark: 'Índice na margem, código anotado e marca de leitura',
    best: 'Faz melhor a leitura e a retomada: serifa confortável e a fita dourada de onde você parou.',
    tradeoff: 'Em troca, o resultado do código fica menos evidente e a página é mais longa no celular.',
    render: (d, z) => <Manual demo={d} zolack={z} /> },
  { id: 'bancada', name: 'Bancada de programação', mark: 'Editor, resultado e linha do erro juntos',
    best: 'Faz melhor o ciclo testar e corrigir: aba do navegador, validador e árvore colados ao código.',
    tradeoff: 'Em troca, a explicação vira um item recolhido e a densidade pesa para iniciantes.',
    render: (d, z) => <Bancada demo={d} zolack={z} /> },
  { id: 'oficina', name: 'Oficina do Zolack', mark: 'Visor do personagem mostra a pista',
    best: 'Faz melhor a personalidade: o visor do Zolack vira a tela de diagnóstico.',
    tradeoff: 'Em troca, molduras e mascote ocupam espaço e cansam mais em leituras longas.',
    render: (d, z) => <Oficina demo={d} zolack={z} /> },
];
const RENDER_NEW: Record<string, (d: Demo, z: ZFn) => ReactNode> = {
  trilha: (d, z) => <Trilha demo={d} zolack={z} />,
  terminal: (d, z) => <Terminal demo={d} zolack={z} />,
  arcade: (d, z) => <Arcade demo={d} zolack={z} />,
};
export const PROPOSALS: PDef[] = [...BASE_PROPOSALS, ...NEW_PROPOSALS.map((p) => ({ ...p, id: p.id as ProposalId, render: RENDER_NEW[p.id] }))];

const TABS: { id: Tab; label: string; icon: Parameters<typeof Icon>[0]['name']; hint: string }[] = [
  { id: 'estudio', label: 'Estúdio', icon: 'eye', hint: 'Monte a aparência: combinação pronta, interface, paleta, botões e fundo animado. A prévia muda na hora.' },
  { id: 'animacoes', label: 'Animações', icon: 'play', hint: 'Escolha um estilo para cada evento. Toque nos estilos para ver cada um; a prévia ao lado usa a sua escolha.' },
  { id: 'zolack', label: 'Zolack', icon: 'star', hint: 'Os cinco GIFs originais: compare o tamanho na tela com o original, veja no celular de 390 px e escolha onde cada um aparece.' },
  { id: 'ofensiva', label: 'Ofensiva', icon: 'review', hint: 'Simule a sequência diária com as regras da V1: dia pendente, primeira aula, segunda aula, proteção e marco.' },
  { id: 'escolha', label: 'Minha escolha', icon: 'check', hint: 'Revise tudo o que escolheu e copie o resumo ou o link para me enviar.' },
];

/** Moldura com a largura real do aparelho; as propostas respondem à largura da moldura (container queries). */
function Frame({ device, children, label, max }: { device: 'mobile' | 'desktop'; children: ReactNode; label: string; max?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const W = device === 'mobile' ? 410 : 1280, H = device === 'mobile' ? 864 : 820;
  useLayoutEffect(() => {
    const el = outer.current; if (!el) return;
    const fit = () => setScale(Math.min(max ?? 1, el.clientWidth / W));
    const ro = new ResizeObserver(fit);
    fit();
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, max]);
  return (
    <figure className={`lab-frame lab-frame-${device}`} ref={outer} aria-label={label}>
      <figcaption>{device === 'mobile' ? 'Celular' : 'Desktop'}{scale < 1 ? ` · ${Math.round(scale * 100)}%` : ''}</figcaption>
      <div className="lab-scaler" style={{ height: H * scale }}>
        <div className="lab-viewport" style={{ width: W, height: H, transform: `scale(${scale})` }}>{children}</div>
      </div>
    </figure>
  );
}

function pulseOf(demo: Demo): BgPulse {
  const k = demo.state.fx.kind;
  return { kind: k === 'press' ? 'press' : k, n: demo.state.fx.n } as BgPulse;
}

/** A prévia: fundo animado, proposta (com troca de tela animada) e a camada do Zolack. */
const zfn: ZFn = (k) => <ZSpot spot={k === 'milestone' ? 'milestone' : k === 'hint' ? 'hint' : 'complete'} />;

/** A prévia: fundo animado, proposta (com troca de tela animada) e o Zolack em GIF nos momentos escolhidos. */
function Preview({ demo, st, replays, original }: { demo: Demo; st: Studio; replays: number; original: boolean }) {
  const p = PROPOSALS.find((x) => x.id === st.p) ?? PROPOSALS[0];
  const { state: s, actions } = demo;
  // No acerto, o código aparece corrigido logo depois da faixa verde.
  useEffect(() => {
    if (!(s.screen === 'lesson' && s.check?.ok && s.moment === 'correct')) return;
    const t = setTimeout(() => actions.showFix(), st.anim.reduced ? 0 : 450 / st.anim.speed);
    return () => clearTimeout(t);
  }, [s.moment, s.fx.n, s.screen]); // eslint-disable-line react-hooks/exhaustive-deps
  const attrs = animAttrs(st.anim);
  return (
    <AnimContext.Provider value={st.anim}>
      <ZolackLabContext.Provider value={{ cfg: st.z, original }}>
        <div className="lab-mix" {...attrs} data-pal={st.pal} data-btn={st.btn} data-corner={st.corner} data-text={st.text} data-bg={st.bg}>
          <div className="v2 lab-bgwrap">
            <AnimatedBackground kind={st.bg as BgKind} intensity={st.bgi} calm={st.calm && demo.state.screen === 'lesson'} pulse={pulseOf(demo)} reduced={st.anim.reduced} />
          </div>
          <div className="scr" key={`${st.p}-${demo.state.screen}-${replays}`}>{p.render(demo, zfn)}</div>
        </div>
      </ZolackLabContext.Provider>
    </AnimContext.Provider>
  );
}

/** Roteiro automático do fluxo da aula (retomar, errar, dica, tentar de novo, acertar, ofensiva). */
function useAutoplay(demo: Demo, bump: () => void) {
  const timers = useRef<number[]>([]);
  const [running, setRunning] = useState(false);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setRunning(false); };
  const play = () => {
    stop();
    setRunning(true);
    const a = demo.actions;
    const steps: [number, () => void][] = [
      [0, () => { a.setScenario('primeira'); bump(); }],
      [1700, () => a.open()],
      [3000, () => a.pickLine(7)],
      [3700, () => a.pickOption('b')],
      [4400, () => a.verify()],
      [7000, () => a.hint()],
      [9400, () => a.retry()],
      [10100, () => a.pickOption('a')],
      [10800, () => a.verify()],
      [15400, () => a.next()],
      [20500, () => setRunning(false)],
    ];
    let acc = 0;
    for (const [t, f] of steps) { acc = t; timers.current.push(window.setTimeout(f, t)); }
    void acc;
  };
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { running, play, stop };
}

function ScenePlayer({ demo, go, auto, compact = false }: { demo: Demo; go: (m: Moment) => void; auto: ReturnType<typeof useAutoplay>; compact?: boolean }) {
  return (
    <div className={`sp3${compact ? ' sp3-compact' : ''}`}>
      <div className="sp3-row">
        <button type="button" className={`lab-btn lab-btn-strong sp3-play${auto.running ? ' is-on' : ''}`} onClick={auto.running ? auto.stop : auto.play}>
          <Icon name={auto.running ? 'cross' : 'play'} size={18} /> {auto.running ? 'Parar o fluxo' : 'Tocar o fluxo completo'}
        </button>
        <button type="button" className="lab-btn" onClick={() => go(demo.state.moment)}><Icon name="reset" size={16} /> Repetir cena</button>
      </div>
      <ol className="sp3-steps" aria-label="Cenas da aula">
        {MOMENTS.map((m, i) => (
          <li key={m.id}>
            <button type="button" aria-pressed={demo.state.moment === m.id} title={m.detail} onClick={() => { auto.stop(); go(m.id); }}>
              <span className="sp3-n" aria-hidden="true">{i + 1}</span>{m.label}
            </button>
          </li>
        ))}
      </ol>
      {!compact && <p className="sp3-detail" aria-live="polite"><strong>{MOMENTS.find((m) => m.id === demo.state.moment)?.label}:</strong> {MOMENTS.find((m) => m.id === demo.state.moment)?.detail}. Tudo é interativo: toque na linha, escolha a correção e aperte Verificar.</p>}
    </div>
  );
}

function Group({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="cg">
      <h3 className="cg-h"><span className="cg-n" aria-hidden="true">{n}</span>{title}</h3>
      {hint && <p className="cg-hint">{hint}</p>}
      {children}
    </section>
  );
}

function StudioControls({ st, set, device, setDevice, bw, setBw }: { st: Studio; set: (p: Partial<Studio>) => void; device: Device; setDevice: (d: Device) => void; bw: boolean; setBw: (v: boolean) => void }) {
  return (
    <div className="ctl">
      <Group n={1} title="Combinações prontas" hint="Um toque aplica interface, fundo, animações e Zolack juntos. Depois ajuste o que quiser.">
        <div className="ctl-presets">
          {PRESETS.map((p) => {
            const pal = PALETTES.find((x) => x.id === p.studio.pal);
            const on = JSON.stringify(studioParams(p.studio)) === JSON.stringify(studioParams(st));
            return (
              <button key={p.id} type="button" className="ctl-preset" aria-pressed={on} onClick={() => set(p.studio)}>
                <span className="ctl-sw" aria-hidden="true">{(pal?.swatch ?? ['#7c3aed', '#f5b829', '#15101e']).map((c, i) => <i key={i} style={{ background: c }} />)}</span>
                <span className="ctl-preset-name">{p.name}{p.recommended && <span className="ctl-reco">recomendada</span>}</span>
                <span className="ctl-preset-detail">{p.detail}</span>
              </button>
            );
          })}
        </div>
      </Group>
      <Group n={2} title="Interface" hint="Seis direções para a mesma aula. Trocar no meio do exercício mantém o mesmo ponto.">
        <div className="ctl-cards">
          {PROPOSALS.map((p) => (
            <label key={p.id} className="ctl-card" title={`${p.best} ${p.tradeoff}`}>
              <input type="radio" name="ctl-p" checked={st.p === p.id} onChange={() => set({ p: p.id })} />
              <span className={`ctl-thumb th-${p.id}`} aria-hidden="true"><i /><i /><i /></span>
              <span className="ctl-card-name">{p.name}</span>
              <span className="ctl-card-mark">{p.mark}</span>
            </label>
          ))}
        </div>
      </Group>
      <Group n={3} title="Paleta">
        <div className="ctl-swatches">
          {PALETTES.map((p) => (
            <label key={p.id} className="ctl-swatch" title={p.detail}>
              <input type="radio" name="ctl-pal" checked={st.pal === p.id} onChange={() => set({ pal: p.id })} />
              <span className="ctl-sw" aria-hidden="true">{p.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
              <span>{p.label}</span>
            </label>
          ))}
        </div>
      </Group>
      <Group n={4} title="Botões" hint="Aperte para sentir: toque, mouse ou Espaço.">
        <div className="ctl-buttons">
          {BUTTON_STYLES.map((b) => (
            <div key={b.id} className={`ctl-btn${st.btn === b.id ? ' is-on' : ''}`}>
              <div className="lab-mix ctl-btn-demo" data-btn={b.id} data-pal={st.pal} {...animAttrs(st.anim)}>
                <div className="v2 ctl-btn-v2"><PressButton tone="primary" onClick={() => set({ btn: b.id })} aria-label={`Botão ${b.label}: escolher`}>{b.label}</PressButton></div>
              </div>
              <span className="ctl-btn-detail">{st.btn === b.id ? <><Icon name="check" size={14} /> Escolhido</> : b.detail}</span>
            </div>
          ))}
        </div>
      </Group>
      <Group n={5} title="Fundo animado" hint="Reage ao acerto, ao erro e à comemoração. Durante a leitura ele pode se acalmar.">
        <div className="ctl-bgs">
          {BACKGROUNDS.map((b) => (
            <button key={b.id} type="button" className="ctl-bg" aria-pressed={st.bg === b.id} onClick={() => set({ bg: b.id })} title={b.detail}>
              <BackgroundPreview kind={b.id} label={b.label} />
            </button>
          ))}
        </div>
        <div className="ctl-row">
          <fieldset className="seg"><legend>Intensidade do fundo</legend>
            {(['suave', 'medio', 'intenso'] as const).map((v) => <label key={v}><input type="radio" name="ctl-bgi" checked={st.bgi === v} onChange={() => set({ bgi: v })} /><span>{v === 'medio' ? 'Médio' : v[0].toUpperCase() + v.slice(1)}</span></label>)}
          </fieldset>
          <label className="lab-toggle"><input type="checkbox" checked={st.calm} onChange={(e) => set({ calm: e.target.checked })} /> Acalmar durante a aula</label>
        </div>
      </Group>
      <Group n={6} title="Texto, cantos e aparelho">
        <div className="ctl-row">
          <fieldset className="seg"><legend>Texto</legend>
            {TEXT_SIZES.map((t) => <label key={t.id}><input type="radio" name="ctl-text" checked={st.text === t.id} onChange={() => set({ text: t.id })} /><span>{t.label}</span></label>)}
          </fieldset>
          <fieldset className="seg"><legend>Cantos</legend>
            {CORNERS.map((c) => <label key={c.id}><input type="radio" name="ctl-corner" checked={st.corner === c.id} onChange={() => set({ corner: c.id })} /><span>{c.label}</span></label>)}
          </fieldset>
          <fieldset className="seg"><legend>Aparelho</legend>
            {([['mobile', 'Celular'], ['desktop', 'Desktop'], ['both', 'Os dois']] as const).map(([id, l]) => <label key={id}><input type="radio" name="ctl-dev" checked={device === id} onChange={() => setDevice(id)} /><span>{l}</span></label>)}
          </fieldset>
          <label className="lab-toggle"><input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} /> Preto e branco</label>
        </div>
      </Group>
    </div>
  );
}

function summaryRows(st: Studio) {
  const p = PROPOSALS.find((x) => x.id === st.p)!;
  const zOn = Z_SPOTS.filter((s) => zOption(st.z, s.id).kind === 'gif').length;
  return [
    { k: 'Interface', v: p.name, tab: 'estudio' as Tab },
    { k: 'Paleta', v: PALETTES.find((x) => x.id === st.pal)?.label ?? st.pal, tab: 'estudio' as Tab },
    { k: 'Botões', v: BUTTON_STYLES.find((x) => x.id === st.btn)?.label ?? st.btn, tab: 'estudio' as Tab },
    { k: 'Fundo', v: `${BACKGROUNDS.find((x) => x.id === st.bg)?.label ?? st.bg} (${st.bgi === 'medio' ? 'médio' : st.bgi}${st.calm ? ', acalma na aula' : ''})`, tab: 'estudio' as Tab },
    { k: 'Texto e cantos', v: `${TEXT_SIZES.find((x) => x.id === st.text)?.label ?? st.text}, ${CORNERS.find((x) => x.id === st.corner)?.label ?? st.corner}`, tab: 'estudio' as Tab },
    { k: 'Animações', v: st.anim.reduced ? 'Movimento reduzido' : `${LEVELS.find((l) => l.id === st.anim.level)?.label}, velocidade ${st.anim.speed === 1 ? 'normal' : st.anim.speed < 1 ? 'lenta' : 'rápida'}`, tab: 'animacoes' as Tab },
    ...CATALOG.map((c) => ({ k: `· ${c.label}`, v: st.anim.reduced ? 'parado' : c.styles.find((s) => s.id === st.anim.s[c.id])?.label ?? '', tab: 'animacoes' as Tab })),
    { k: 'Zolack', v: `GIF em ${zOn} de ${Z_SPOTS.length} momentos`, tab: 'zolack' as Tab },
    ...Z_SPOTS.map((s) => ({ k: `· ${s.label}`, v: zOption(st.z, s.id).label, tab: 'zolack' as Tab })),
  ];
}

function MyChoice({ st, setTab, link, apply }: { st: Studio; setTab: (t: Tab) => void; link: string; apply: (s: Studio) => void }) {
  const rows = summaryRows(st);
  const text = `Minha escolha para o CodeCK:\n${rows.map((r) => `${r.k.replace('· ', '  - ')}: ${r.v}`).join('\n')}\nLink: ${link}`;
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (what: 'texto' | 'link') => {
    try { await navigator.clipboard.writeText(what === 'texto' ? text : link); setCopied(what); } catch { setCopied('erro'); }
    setTimeout(() => setCopied(null), 2200);
  };
  const reco = PRESETS.find((p) => p.recommended)!;
  return (
    <div className="mc">
      <div className="mc-actions">
        <button type="button" className="lab-btn lab-btn-strong" onClick={() => copy('texto')}><Icon name="brief" size={16} /> Copiar resumo</button>
        <button type="button" className="lab-btn" onClick={() => copy('link')}><Icon name="arrow" size={16} /> Copiar link desta combinação</button>
        <span className="mc-copied" aria-live="polite">{copied === 'texto' ? 'Resumo copiado.' : copied === 'link' ? 'Link copiado.' : copied === 'erro' ? 'Não foi possível copiar; selecione o texto abaixo.' : ''}</span>
      </div>
      <table className="lab-table mc-table">
        <caption className="sr-only">Resumo da sua combinação</caption>
        <tbody>{rows.map((r, i) => <tr key={i} className={r.k.startsWith('·') ? 'mc-sub' : ''}><th scope="row">{r.k.replace('· ', '')}</th><td>{r.v}</td><td><button type="button" className="mc-edit" onClick={() => setTab(r.tab)}>Alterar</button></td></tr>)}</tbody>
      </table>
      <details className="mc-text"><summary>Ver o resumo em texto</summary><pre>{text}</pre></details>
      <section className="lab-reco" aria-labelledby="reco-h">
        <h3 id="reco-h">Minha recomendação: {reco.name}</h3>
        <p>Para estudar, o que mais importa é ler sem cansar, entender o erro rápido e sentir que avançou. Por isso recomendo o Manual de campo na paleta ametista, com fundo aurora suave que se acalma durante a aula: a tela fica viva na entrada e na comemoração, mas não disputa atenção com o texto.</p>
        <p>Nas animações: botão de base espessa (dá para sentir o clique sem atrasar), escolha com brilho, acerto com o check desenhado, erro que só balança e aponta a parte corrigível, dica com holofote, XP em orbes, ofensiva com a chama explodindo e confete no fim. É expressivo como o Duolingo, mas o exagero fica reservado para o que é raro.</p>
        <p>O Zolack com os GIFs aprovados: aceno grande na tela Aprender, pensando ao lado da dica e do erro (sem empurrar o botão) e comemorando na conclusão e no marco de ofensiva. Se quiser mais energia, a combinação Duolingo total mostra o outro extremo.</p>
        <button type="button" className="lab-btn lab-btn-strong" onClick={() => apply(reco.studio)}><Icon name="check" size={16} /> Aplicar a recomendada</button>
      </section>
    </div>
  );
}

function FullControls({ st, set, demo, go, auto }: { st: Studio; set: (p: Partial<Studio>) => void; demo: Demo; go: (m: Moment) => void; auto: ReturnType<typeof useAutoplay> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="fc-fab" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="list" size={18} /> Lab</button>
      {open && (
        <div className="fc" role="dialog" aria-label="Controles do laboratório">
          <div className="fc-row"><span>Combinação pronta</span>{PRESETS.map((p) => <button key={p.id} type="button" onClick={() => set(p.studio)}>{p.name}</button>)}</div>
          <div className="fc-row"><span>Interface</span>{PROPOSALS.map((p) => <button key={p.id} type="button" aria-pressed={st.p === p.id} onClick={() => set({ p: p.id })}>{p.name.split(' ')[0]}</button>)}</div>
          <div className="fc-row"><span>Cena</span>
            <button type="button" onClick={auto.running ? auto.stop : auto.play}>{auto.running ? 'Parar fluxo' : 'Tocar fluxo'}</button>
            {MOMENTS.map((m) => <button key={m.id} type="button" aria-pressed={demo.state.moment === m.id} onClick={() => go(m.id)}>{m.label}</button>)}
          </div>
          <div className="fc-row"><span>Ofensiva</span>{SCENARIOS.map((s) => <button key={s.id} type="button" aria-pressed={demo.state.scenario === s.id} onClick={() => demo.actions.setScenario(s.id)}>{s.label}</button>)}</div>
          <div className="fc-row"><span>Fundo</span>{BACKGROUNDS.map((b) => <button key={b.id} type="button" aria-pressed={st.bg === b.id} onClick={() => set({ bg: b.id })}>{b.label}</button>)}</div>
          <label className="lab-toggle"><input type="checkbox" checked={st.anim.reduced} onChange={(e) => set({ anim: { ...st.anim, reduced: e.target.checked } })} /> Movimento reduzido</label>
          <button type="button" className="lab-btn" onClick={() => setOpen(false)}>Fechar</button>
        </div>
      )}
    </>
  );
}

export default function LabV2({ standalone = false }: { standalone?: boolean }) {
  const init = useRef(readHash()).current;
  const demo = useDemo(init.s ?? 'pendente');
  const [tab, setTab] = useState<Tab>(init.tab);
  const [st, setSt] = useState<Studio>(() => (location.hash.includes('a=') || !prefersReducedMotion() ? init.studio : { ...init.studio, anim: { ...init.studio.anim, reduced: true } }));
  const [device, setDevice] = useState<Device>(init.d);
  const [bw, setBw] = useState(init.bw);
  const [original, setOriginal] = useState(false);
  const [replays, setReplays] = useState(0);
  const set = (p: Partial<Studio>) => setSt((s) => ({ ...s, ...p }));
  const bump = () => setReplays((n) => n + 1);
  const go = (m: Moment) => { demo.actions.goTo(m); bump(); };
  const auto = useAutoplay(demo, bump);
  const full = init.full;

  useEffect(() => { document.title = 'Laboratório de design · CodeCK'; if (init.m && init.m !== 'home') demo.actions.goTo(init.m); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const params = useMemo(() => {
    const h = new URLSearchParams({ tab, ...studioParams(st), d: device, m: demo.state.moment, s: demo.state.scenario });
    if (bw) h.set('bw', '1');
    if (full) h.set('full', '1');
    return h;
  }, [tab, st, device, demo.state.moment, demo.state.scenario, bw, full]);
  useEffect(() => { try { history.replaceState(null, '', `${location.pathname}${location.search}#${params}`); } catch { /* moldura sem permissão */ } }, [params]);
  const link = (() => { try { const u = new URL(location.href); const h = new URLSearchParams(params); h.delete('tab'); u.hash = h.toString(); return u.toString(); } catch { return ''; } })();

  const view = <Preview demo={demo} st={st} replays={replays} original={original} />;
  const current = PROPOSALS.find((p) => p.id === st.p)!;

  if (full) {
    return (
      <div className={`lab-full${bw ? ' lab-bw' : ''}`}>
        <div className="lab-viewport lab-viewport-full">{view}</div>
        <FullControls st={st} set={set} demo={demo} go={go} auto={auto} />
      </div>
    );
  }

  const fullHref = `#${(() => { const h = new URLSearchParams(params); h.set('full', '1'); h.delete('tab'); return h; })()}`;
  const stage = (
    <section id="lab-stage" className={`lab-stage lab-stage-${device}`} aria-label={`Prévia: ${current.name}`} tabIndex={-1}>
      {(device === 'mobile' || device === 'both') && <Frame device="mobile" label={`${current.name} no celular`}>{view}</Frame>}
      {(device === 'desktop' || device === 'both') && <Frame device="desktop" label={`${current.name} no desktop`}>{view}</Frame>}
    </section>
  );
  const side = (
    <aside className="lab-side" aria-label="Prévia no celular">
      <Frame device="mobile" label={`${current.name} no celular`} max={0.82}>{view}</Frame>
      <ScenePlayer demo={demo} go={go} auto={auto} compact />
    </aside>
  );
  const info = TABS.find((t) => t.id === tab)!;

  return (
    <div className={`lab lab3${bw ? ' lab-bw' : ''}`}>
      <a href="#lab-tabpanel" className="lab-skip">Pular para o conteúdo</a>
      <header className="lab-head">
        <div>
          <img className="lab-mark" src={`${import.meta.env.BASE_URL}brand/codeck-arena.svg`} alt="CodeCK" width={300} height={120} />
          <p className="lab-eyebrow">Laboratório de design</p>
          <h1>Monte o CodeCK do seu jeito</h1>
          <ol className="lab-steps" aria-label="Como usar">
            <li><b>1</b> Escolha uma combinação pronta ou monte a sua no Estúdio.</li>
            <li><b>2</b> Toque em "Tocar o fluxo completo" ou faça a aula: erre, peça dica, acerte.</li>
            <li><b>3</b> Ajuste animações e Zolack e copie a sua escolha em "Minha escolha".</li>
          </ol>
        </div>
        <nav className="lab-links" aria-label="Atalhos">
          <a href={fullHref} target="_blank" rel="noopener"><Icon name="arrow" size={16} /> Tela cheia (celular)</a>
          {!standalone && <a href="/design-lab">Lab de design 1</a>}
          {!standalone && <a href="/laboratorio">Laboratório de programação</a>}
        </nav>
      </header>

      <div className="lab-tabs" role="tablist" aria-label="Seções do laboratório">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="lab-tabpanel" onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={18} /> {t.label}
          </button>
        ))}
      </div>
      <div className="lab-summary" aria-label="Sua combinação atual">
        <span className="lab-summary-k">Sua combinação:</span>
        {summaryRows(st).filter((r) => !r.k.startsWith('·')).map((r) => <button key={r.k} type="button" className="lab-chip" onClick={() => setTab(r.tab)}><b>{r.k}</b> {r.v}</button>)}
      </div>

      <div id="lab-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="lab-panel" tabIndex={-1}>
        <p className="lab-panel-hint"><Icon name="hint" size={16} /> {info.hint}</p>
        {tab === 'estudio' && (
          <div className="st-layout">
            <div className="st-preview">
              {stage}
              <ScenePlayer demo={demo} go={go} auto={auto} />
            </div>
            <div className="st-controls"><StudioControls st={st} set={set} device={device} setDevice={setDevice} bw={bw} setBw={setBw} /></div>
          </div>
        )}
        {tab === 'animacoes' && <div className="tab-split"><AnimGallery anim={st.anim} setAnim={(anim) => set({ anim })} />{side}</div>}
        {tab === 'zolack' && <div className="tab-split"><ZolackGifs z={st.z} setZ={(z) => set({ z })} original={original} setOriginal={setOriginal}
          still={st.anim.reduced} setStill={(v) => set({ anim: { ...st.anim, reduced: v } })} />{side}</div>}
        {tab === 'ofensiva' && <div className="tab-split"><StreakSim demo={demo} go={go} />{side}</div>}
        {tab === 'escolha' && <div className="tab-split"><MyChoice st={st} setTab={setTab} link={link} apply={(s) => setSt(s)} />{side}</div>}
      </div>
      <footer className="lab-foot">
        <p>Aula real do catálogo: Estrutura de um documento HTML, exercício 5 de 5. Nada é gravado. O redesign do restante do app espera a sua escolha.</p>
        <button type="button" className="lab-btn" onClick={() => { setSt(DEFAULT_STUDIO); demo.actions.setScenario('pendente'); bump(); }}><Icon name="reset" size={16} /> Restaurar padrão</button>
      </footer>
    </div>
  );
}
