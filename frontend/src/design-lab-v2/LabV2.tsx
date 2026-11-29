import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
import { decodeMix, DEFAULT_MIX, encodeMix, EVENTS, motionAttrs, MotionContext, prefersReducedMotion, REDUCED_MIX, type Mix } from './motion';
import { MixTable, MotionBench } from './MotionBench';
import { Manual } from './proposals/Manual';
import { Bancada } from './proposals/Bancada';
import { Oficina } from './proposals/Oficina';
import { FreezeIcon, StreakIcon, type StreakState } from './StreakIcon';
import { SCENARIOS, plural, type ScenarioId } from './streak';
import { ZolackMoment, type ZolackMode } from './zolack/ZolackMoment';
import { ZGif } from './ui';
import { ZolackStage } from './zolack/ZolackStage';
import './base.css';
import './lab.css';

type ProposalId = 'manual' | 'bancada' | 'oficina';
type Device = 'mobile' | 'desktop' | 'both';
type ZFn = (k: 'milestone' | 'lesson' | 'hint') => ReactNode;

export const PROPOSALS: { id: ProposalId; name: string; mark: string; best: string; tradeoff: string; render: (d: Demo, z: ZFn) => ReactNode }[] = [
  {
    id: 'manual', name: 'Manual de campo', mark: 'Índice na margem, código anotado e marca de leitura',
    best: 'Faz melhor a leitura e a retomada: serifa confortável para a aula inteira, o sumário fica na margem e a fita dourada mostra onde você parou.',
    tradeoff: 'Em troca, o resultado do código fica menos evidente e no celular a página é mais longa de rolar.',
    render: (d, z) => <Manual demo={d} zolack={z} />,
  },
  {
    id: 'bancada', name: 'Bancada de programação', mark: 'Editor, resultado e linha do erro juntos',
    best: 'Faz melhor o ciclo testar e corrigir: a aba do navegador, o validador e a árvore do documento ficam colados ao código, também no celular.',
    tradeoff: 'Em troca, a explicação vira um item recolhido e a densidade de ferramenta pesa para quem está começando.',
    render: (d, z) => <Bancada demo={d} zolack={z} />,
  },
  {
    id: 'oficina', name: 'Oficina do Zolack', mark: 'Visor do personagem mostra a pista',
    best: 'Faz melhor a personalidade: o visor do peito do Zolack vira a tela de diagnóstico e a pista marca a região do erro sem entregar a linha.',
    tradeoff: 'Em troca, molduras e mascote ocupam espaço e o visual pesado cansa mais em sessões longas de leitura.',
    render: (d, z) => <Oficina demo={d} zolack={z} />,
  },
];

function readHash() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const pick = <T extends string>(k: string, list: readonly T[], def: T) => (list.includes(h.get(k) as T) ? (h.get(k) as T) : def);
  return {
    p: pick('p', ['manual', 'bancada', 'oficina'] as const, 'manual'),
    d: pick('d', ['mobile', 'desktop', 'both'] as const, 'both'),
    m: pick('m', MOMENTS.map((x) => x.id), 'home' as Moment),
    s: pick('s', SCENARIOS.map((x) => x.id), 'pendente' as ScenarioId),
    z: pick('z', ['3d', 'gif'] as const, '3d'),
    mix: decodeMix(h.get('mx')),
    full: h.get('full') === '1',
    bw: h.get('bw') === '1',
  };
}

/** Moldura com a largura real do aparelho; as propostas respondem à largura da moldura (container queries). */
function Frame({ device, children, label }: { device: 'mobile' | 'desktop'; children: ReactNode; label: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const W = device === 'mobile' ? 410 : 1280, H = device === 'mobile' ? 864 : 820;
  useLayoutEffect(() => {
    const el = outer.current; if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / W));
    const ro = new ResizeObserver(fit);
    fit();
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  return (
    <figure className={`lab-frame lab-frame-${device}`} ref={outer} aria-label={label}>
      <figcaption>{device === 'mobile' ? 'Celular · 390 px' : 'Desktop · 1280 px'}{scale < 1 ? ` · exibido a ${Math.round(scale * 100)}%` : ''}</figcaption>
      <div className="lab-scaler" style={{ height: H * scale }}>
        <div className="lab-viewport" style={{ width: W, height: H, transform: `scale(${scale})` }}>{children}</div>
      </div>
    </figure>
  );
}

function StreakSim({ demo, go }: { demo: Demo; go: (m: Moment) => void }) {
  const { state: s, streak: st, actions } = demo;
  const run = (id: ScenarioId) => {
    actions.setScenario(id);
    if (id === 'primeira' || id === 'segunda' || id === 'marco') setTimeout(() => go('correct'), 0);
  };
  const sizes = [16, 20, 24, 32, 48];
  const states: { id: StreakState; label: string }[] = [
    { id: 'active', label: 'Hoje garantido' }, { id: 'pending', label: 'Hoje pendente' }, { id: 'frozen', label: 'Dia coberto por proteção' },
    { id: 'milestone', label: 'Marco' }, { id: 'off', label: 'Sem sequência' },
  ];
  return (
    <section className="lab-sec" aria-labelledby="of-h" id="ofensiva">
      <h2 id="of-h">Ofensiva: simulador com as regras da V1</h2>
      <p className="lab-lead">Os dados são de demonstração e ficam só nesta página; o cálculo é o mesmo do backend (2 proteções no máximo, uma consumida por dia sem estudo, reposição a cada 7 dias estudados). Escolha um cenário: a prévia acima vai para o ponto certo e você termina a ação.</p>
      <div className="of-grid">
        {SCENARIOS.map((sc, i) => (
          <article key={sc.id} className="of-card" data-on={s.scenario === sc.id ? '' : undefined}>
            <h3><span aria-hidden="true">{i + 1}</span> {sc.label}</h3>
            <p>{sc.detail}</p>
            <button type="button" className="lab-btn lab-btn-strong" onClick={() => run(sc.id)} aria-pressed={s.scenario === sc.id}>
              <Icon name="play" size={16} /> Simular
            </button>
            {(sc.id === 'primeira' || sc.id === 'segunda' || sc.id === 'marco') && <p className="of-step">Depois, toque em <strong>Continuar</strong> na faixa verde.</p>}
          </article>
        ))}
      </div>
      <div className="of-status" aria-live="polite">
        <p><strong>Agora:</strong> {plural(s.shownStreak, 'dia', 'dias')} · {st.studiedToday && s.pendingStreak === null ? 'hoje garantido' : 'hoje pendente'} · recorde {plural(Math.max(st.best, s.shownStreak), 'dia', 'dias')} · {st.freezes} de 2 proteções · {s.lessonsToday} {s.lessonsToday === 1 ? 'aula' : 'aulas'} hoje · marcos já comemorados: {s.celebrated.join(', ')}</p>
        <div className="of-actions">
          <button type="button" className="lab-btn" onClick={() => actions.extraLesson()}><Icon name="check" size={16} /> Concluir outra aula hoje</button>
          <button type="button" className="lab-btn" onClick={() => actions.panel(true)}><StreakIcon state="active" size={16} /> Abrir histórico</button>
        </div>
        <p className="of-hint">"Concluir outra aula hoje" mostra a regra do marco: depois da comemoração dos 30 dias, a segunda aula soma XP e só confirma o dia.</p>
      </div>
      <div className="of-icons">
        <h3>Ícone da ofensiva</h3>
        <p className="lab-lead">Chama com o prompt de terminal recortado. Os estados mudam de forma, não só de cor: cheio, vazado e tracejado, dentro do escudo, com raios, riscado.</p>
        <table className="of-table">
          <caption className="sr-only">Estados do ícone em vários tamanhos</caption>
          <thead><tr><th scope="col">Estado</th>{sizes.map((z) => <th key={z} scope="col">{z} px</th>)}<th scope="col">Preto e branco</th></tr></thead>
          <tbody>
            {states.map((x) => (
              <tr key={x.id}><th scope="row">{x.label}</th>{sizes.map((z) => <td key={z}><StreakIcon state={x.id} size={z} /></td>)}<td className="of-bw"><StreakIcon state={x.id} size={24} /></td></tr>
            ))}
            <tr><th scope="row">Proteção disponível / usada</th>{sizes.map((z) => <td key={z}><FreezeIcon size={z} /> <FreezeIcon size={z} used /></td>)}<td className="of-bw"><FreezeIcon size={24} /> <FreezeIcon size={24} used /></td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function useZolack(mode: ZolackMode, mix: Mix): ZFn {
  return (k) => {
    if (k === 'milestone') return <ZolackMoment clip="marco" mode={mode} size={190} amp={mix.celebrate === 'exagerado' ? 1.3 : 1} reduced={mix.celebrate === 'reduzido'} />;
    if (k === 'hint') return <ZolackMoment clip="pista" mode={mode} size={150} reduced={mix.wrong === 'reduzido'} />;
    return <ZGif move="celebrate" size={mix.celebrate === 'exagerado' ? 120 : 96} still={mix.celebrate === 'reduzido'} />;
  };
}

/** Controles do modo tela cheia (para usar no celular): proposta, momento, cenário e movimento. */
function FullControls({ proposal, setProposal, demo, mix, setMix, go }: { proposal: ProposalId; setProposal: (p: ProposalId) => void; demo: Demo; mix: Mix; setMix: (m: Mix) => void; go: (m: Moment) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="fc-fab" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="list" size={18} /> Lab</button>
      {open && (
        <div className="fc" role="dialog" aria-label="Controles do laboratório">
          <div className="fc-row"><span>Proposta</span>{PROPOSALS.map((p) => <button key={p.id} type="button" aria-pressed={proposal === p.id} onClick={() => setProposal(p.id)}>{p.name.split(' ')[0]}</button>)}</div>
          <div className="fc-row"><span>Momento</span>{MOMENTS.map((m) => <button key={m.id} type="button" aria-pressed={demo.state.moment === m.id} onClick={() => go(m.id)}>{m.label}</button>)}</div>
          <div className="fc-row"><span>Ofensiva</span>{SCENARIOS.map((s) => <button key={s.id} type="button" aria-pressed={demo.state.scenario === s.id} onClick={() => demo.actions.setScenario(s.id)}>{s.label}</button>)}</div>
          <MixTable mix={mix} setMix={setMix} compact />
          <button type="button" className="lab-btn" onClick={() => setOpen(false)}>Fechar</button>
        </div>
      )}
    </>
  );
}

export default function LabV2({ standalone = false }: { standalone?: boolean }) {
  const initial = useRef(readHash()).current;
  const demo = useDemo(initial.s);
  const [proposal, setProposal] = useState<ProposalId>(initial.p);
  const [device, setDevice] = useState<Device>(initial.d);
  const [bw, setBw] = useState(initial.bw);
  const [zmode, setZmode] = useState<ZolackMode>(initial.z);
  const [mix, setMix] = useState<Mix>(initial.mix ?? (prefersReducedMotion() ? REDUCED_MIX : DEFAULT_MIX));
  const [replays, setReplays] = useState(0);
  const lastMix = useRef<Mix>(DEFAULT_MIX);
  const full = initial.full;
  const current = PROPOSALS.find((p) => p.id === proposal)!;
  const reduced = EVENTS.every((e) => mix[e.id] === 'reduzido');
  const zolack = useZolack(zmode, mix);
  const go = (m: Moment) => { demo.actions.goTo(m); setReplays((n) => n + 1); };

  useEffect(() => { document.title = 'Laboratório de design 2 · CodeCK'; if (initial.m !== 'home') demo.actions.goTo(initial.m); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = new URLSearchParams({ p: proposal, d: device, m: demo.state.moment, s: demo.state.scenario, z: zmode, mx: encodeMix(mix) });
    if (bw) h.set('bw', '1');
    if (full) h.set('full', '1');
    try { history.replaceState(null, '', `${location.pathname}${location.search}#${h}`); } catch { /* moldura que não permite alterar o endereço */ }
  }, [proposal, device, demo.state.moment, demo.state.scenario, zmode, mix, bw, full]);

  const view = (
    <MotionContext.Provider value={mix}>
      <div className="lab-mix" {...motionAttrs(mix)} key={`${proposal}-${replays}`}>{current.render(demo, zolack)}</div>
    </MotionContext.Provider>
  );

  if (full) {
    return (
      <div className={`lab-full${bw ? ' lab-bw' : ''}`}>
        <div className="lab-viewport lab-viewport-full">{view}</div>
        <FullControls proposal={proposal} setProposal={setProposal} demo={demo} mix={mix} setMix={setMix} go={go} />
      </div>
    );
  }

  const fullHref = `#${new URLSearchParams({ p: proposal, m: demo.state.moment, s: demo.state.scenario, z: zmode, mx: encodeMix(mix), full: '1' })}`;
  return (
    <div className={`lab${bw ? ' lab-bw' : ''}`}>
      <a href="#lab-stage" className="lab-skip">Pular para a prévia</a>
      <header className="lab-head">
        <div>
          <p className="lab-eyebrow">CodeCK · laboratório de design 2</p>
          <h1>Tema escuro, movimento e ofensiva</h1>
          <p className="lab-lead">Aula real do catálogo: <strong>Estrutura de um documento HTML</strong>, exercício 5 de 5 (depuração). As três direções usam o mesmo estado: troque de proposta no meio do exercício e continue do mesmo ponto. Nada é gravado.</p>
        </div>
        <nav className="lab-links" aria-label="Atalhos">
          <a href={fullHref} target="_blank" rel="noopener"><Icon name="arrow" size={16} /> Abrir em tela cheia (celular)</a>
          {!standalone && <a href="/design-lab">Lab de design 1</a>}
          {!standalone && <a href="/laboratorio">Laboratório de programação</a>}
        </nav>
      </header>

      <section className="lab-controls" aria-label="Controles da prévia">
        <fieldset className="lab-proposals">
          <legend>Direção visual</legend>
          {PROPOSALS.map((p, i) => (
            <label key={p.id} className="lab-proposal">
              <input type="radio" name="lab-proposal" checked={proposal === p.id} onChange={() => setProposal(p.id)} />
              <span className="lab-proposal-name"><span className="lab-num" aria-hidden="true">{i + 1}</span> {p.name}</span>
              <span className="lab-proposal-mark">{p.mark}</span>
              <span className="lab-proposal-text">{p.best} {p.tradeoff}</span>
            </label>
          ))}
        </fieldset>
        <div className="lab-row">
          <div role="group" aria-label="Momento da aula" className="lab-seg lab-moments">
            <span className="lab-group-label">Cena</span>
            {MOMENTS.map((m, i) => (
              <button key={m.id} type="button" aria-pressed={demo.state.moment === m.id} title={m.detail} onClick={() => go(m.id)}><span aria-hidden="true">{i + 1}</span> {m.label}</button>
            ))}
            <button type="button" className="lab-replay" onClick={() => go(demo.state.moment)}><Icon name="reset" size={16} /> Repetir cena</button>
          </div>
        </div>
        <div className="lab-row">
          <div role="group" aria-label="Dispositivo" className="lab-seg">
            <span className="lab-group-label">Aparelho</span>
            {([['mobile', 'Celular'], ['desktop', 'Desktop'], ['both', 'Lado a lado']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)}>{label}</button>
            ))}
          </div>
          <div role="group" aria-label="Zolack nos grandes momentos" className="lab-seg">
            <span className="lab-group-label">Zolack no marco e na pista</span>
            <button type="button" aria-pressed={zmode === '3d'} onClick={() => setZmode('3d')}>3D</button>
            <button type="button" aria-pressed={zmode === 'gif'} onClick={() => setZmode('gif')}>GIF</button>
          </div>
          <label className="lab-toggle"><input type="checkbox" checked={reduced} onChange={(e) => { if (e.target.checked) { lastMix.current = mix; setMix(REDUCED_MIX); } else setMix(lastMix.current.press === 'reduzido' ? DEFAULT_MIX : lastMix.current); }} /> Movimento reduzido</label>
          <label className="lab-toggle"><input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} /> Preto e branco</label>
          <button type="button" className="lab-btn" onClick={() => { demo.actions.setScenario('pendente'); setReplays((n) => n + 1); }}><Icon name="reset" size={16} /> Reiniciar</button>
        </div>
        <details className="lab-mixbox">
          <summary>Animação por evento: {EVENTS.map((e) => `${e.label} ${mix[e.id]}`).join(' · ')}</summary>
          <MixTable mix={mix} setMix={setMix} />
        </details>
        <p className="lab-detail" aria-live="polite"><strong>{MOMENTS.find((m) => m.id === demo.state.moment)?.label}:</strong> {MOMENTS.find((m) => m.id === demo.state.moment)?.detail}. Cenário da ofensiva: {SCENARIOS.find((x) => x.id === demo.state.scenario)?.label.toLowerCase()}.</p>
      </section>

      <section id="lab-stage" className={`lab-stage lab-stage-${device}`} aria-label={`Prévia: ${current.name}`} tabIndex={-1}>
        {(device === 'mobile' || device === 'both') && <Frame device="mobile" label={`${current.name} no celular`}>{view}</Frame>}
        {(device === 'desktop' || device === 'both') && <Frame device="desktop" label={`${current.name} no desktop`}>{view}</Frame>}
      </section>

      <MotionBench mix={mix} setMix={setMix} />
      <StreakSim demo={demo} go={go} />
      <ZolackStage />

      <section className="lab-sec lab-reco" aria-labelledby="reco-h" id="recomendacao">
        <h2 id="reco-h">Recomendação: Manual de campo, com o resultado da Bancada e o visor da Oficina na pista</h2>
        <p>Estudar no CodeCK é, na maior parte do tempo, ler uma explicação curta e responder exercícios objetivos. O Manual dá a melhor leitura no escuro (serifa grande, linhas curtas, sumário na margem) e a fita dourada responde "onde eu parei" sem procurar. Para os exercícios de código e depuração, vale trazer da Bancada a faixa de resultado colada ao código, porque ela mostra o efeito do erro sem trocar de tela. Do visor da Oficina, vale usar só a pista: ele marca a região do problema e deixa o estudante achar a linha.</p>
        <p>No movimento, a combinação recomendada é clique expressivo, acerto expressivo, erro expressivo e comemoração exagerada (a que abre esta página). O clique curto não atrasa quem responde rápido; o erro balança pouco, aponta a parte corrigível e oferece "Tentar de novo" na hora, sem punir; a comemoração exagerada fica reservada para fim de aula e marcos, que são raros e merecidos. O movimento reduzido mantém tudo legível por texto, ícone e estado.</p>
        <p>Na ofensiva, o bloco que junta contador, ícone, estado de hoje e "Continuar aula" deixa o próximo passo a um toque, e o contador só muda quando a aula termina, para o estudante ligar o esforço ao resultado. O Zolack aparece em GIF na maior parte do tempo e em 3D só no marco, onde o salto com antecipação justifica o carregamento.</p>
        <table className="lab-table">
          <caption className="sr-only">Resumo das três propostas</caption>
          <thead><tr><th scope="col">Proposta</th><th scope="col">Faz melhor</th><th scope="col">Concessão</th></tr></thead>
          <tbody>{PROPOSALS.map((p) => <tr key={p.id}><th scope="row">{p.name}</th><td>{p.best}</td><td>{p.tradeoff}</td></tr>)}</tbody>
        </table>
        <p className="lab-note">Fontes empacotadas no app: Nunito nos botões e contadores das três propostas; Newsreader e IBM Plex Mono no Manual; IBM Plex Sans Condensed e JetBrains Mono na Bancada; Chakra Petch e JetBrains Mono na Oficina. Mascote: GIFs do projeto e o modelo assets/brand/Zolack.glb, comprimido para a web e articulado em tempo de execução.</p>
      </section>
    </div>
  );
}
