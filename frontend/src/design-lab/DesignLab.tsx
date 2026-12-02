import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/newsreader/latin-400-italic.css';
import '@fontsource/newsreader/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-700.css';
import { MOMENTS, useDemo, type Demo, type Moment } from './engine';
import { Icon } from './icons';
import { Manual } from './proposals/Manual';
import { Bancada } from './proposals/Bancada';
import { Oficina } from './proposals/Oficina';
import './design-lab.css';

type ProposalId = 'manual' | 'bancada' | 'oficina';
type Device = 'mobile' | 'desktop' | 'both';

export const PROPOSALS: { id: ProposalId; name: string; best: string; tradeoff: string; render: (d: Demo) => ReactNode }[] = [
  {
    id: 'manual', name: 'Manual de campo',
    best: 'Faz melhor a retomada: a marca de leitura mostra o exercício exato onde você parou e a explicação, o exemplo anotado e o fluxograma ficam a um passo do exercício.',
    tradeoff: 'Em troca, rende a página mais longa de rolar no celular e dá menos palco à execução do código e ao mascote.',
    render: (d) => <Manual demo={d} />,
  },
  {
    id: 'bancada', name: 'Bancada de programação',
    best: 'Faz melhor o ciclo escrever, executar e corrigir: o que você escreveu fica ao lado do que obteve, e o erro leva direto à linha certa sem perder o cursor ao trocar de painel no celular.',
    tradeoff: 'Em troca, a explicação da aula vira uma aba secundária e a densidade de ferramenta pode intimidar quem está começando ou faz exercícios que não são de código.',
    render: (d) => <Bancada demo={d} />,
  },
  {
    id: 'oficina', name: 'Oficina do Zolack',
    best: 'Faz melhor a personalidade: o visor do Zolack conduz a depuração, o dourado marca a linha que merece revisão e nada ali poderia ser de outro produto.',
    tradeoff: 'Em troca, molduras e mascote ocupam espaço e pedem disciplina para não virar decoração; no celular o visor desce para baixo do código.',
    render: (d) => <Oficina demo={d} />,
  },
];

function readHash() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const p = (['manual', 'bancada', 'oficina'].includes(h.get('p') || '') ? h.get('p') : 'manual') as ProposalId;
  const d = (['mobile', 'desktop', 'both'].includes(h.get('d') || '') ? h.get('d') : 'both') as Device;
  const m = (MOMENTS.some((x) => x.id === h.get('m')) ? h.get('m') : 'home') as Moment;
  return { p, d, m, full: h.get('full') === '1', bw: h.get('bw') === '1' };
}

/** Moldura com largura real do dispositivo; o layout das propostas responde à largura da moldura (container queries). */
function Frame({ device, children, label }: { device: 'mobile' | 'desktop'; children: ReactNode; label: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const W = device === 'mobile' ? 410 : 1280, H = device === 'mobile' ? 864 : 820; // celular: 390 px úteis + moldura
  useLayoutEffect(() => {
    const el = outer.current; if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / W)));
    setScale(Math.min(1, el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  return (
    <figure className={`dl-frame dl-frame-${device}`} ref={outer} aria-label={label}>
      <figcaption>{device === 'mobile' ? 'Celular · 390 px' : 'Desktop · 1280 px'}{scale < 1 ? ` · exibido a ${Math.round(scale * 100)}%` : ''}</figcaption>
      <div className="dl-scaler" style={{ height: H * scale }}>
        <div className="dl-viewport" style={{ width: W, height: H, transform: `scale(${scale})` }}>{children}</div>
      </div>
    </figure>
  );
}

export default function DesignLab({ standalone = false }: { standalone?: boolean }) {
  const initial = useRef(readHash()).current;
  const demo = useDemo();
  const [proposal, setProposal] = useState<ProposalId>(initial.p);
  const [device, setDevice] = useState<Device>(initial.d);
  const [bw, setBw] = useState(initial.bw);
  const full = initial.full;
  const current = PROPOSALS.find((p) => p.id === proposal)!;

  useEffect(() => { document.title = 'Laboratório de design · CodeCK'; if (initial.m !== 'home') demo.actions.goTo(initial.m); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = new URLSearchParams({ p: proposal, d: device, m: demo.state.moment });
    if (bw) h.set('bw', '1');
    if (full) h.set('full', '1');
    try { history.replaceState(null, '', `${location.pathname}${location.search}#${h}`); } catch { /* moldura que não permite alterar o endereço */ }
  }, [proposal, device, demo.state.moment, bw, full]);

  if (full) {
    // Modo tela cheia: a proposta ocupa a janela real (usado nas capturas e para testar no aparelho).
    return <div className={`dl-full${bw ? ' dl-bw' : ''}`}><div className="dl-viewport dl-viewport-full">{current.render(demo)}</div></div>;
  }

  return (
    <div className={`dl${bw ? ' dl-bw' : ''}`}>
      <a href="#dl-stage" className="dl-skip">Pular para a prévia</a>
      <header className="dl-head">
        <div>
          <p className="dl-eyebrow">CodeCK · laboratório de design</p>
          <h1>Três direções para a mesma aula</h1>
          <p className="dl-lead">Aula real do catálogo: <strong>Laços de repetição</strong> (JavaScript, Fundamentos). Os estados são de demonstração: nada é gravado e você pode repetir o fluxo quantas vezes quiser.</p>
        </div>
        {!standalone && (
          <nav className="dl-links" aria-label="Sair do laboratório">
            <a href="/aprender">Voltar ao app</a>
            <a href="/laboratorio">Laboratório de programação</a>
          </nav>
        )}
      </header>

      <section className="dl-controls" aria-label="Controles da comparação">
        <fieldset className="dl-proposals">
          <legend>Proposta</legend>
          {PROPOSALS.map((p, i) => (
            <label key={p.id} className="dl-proposal">
              <input type="radio" name="dl-proposal" value={p.id} checked={proposal === p.id} onChange={() => setProposal(p.id)} />
              <span className="dl-proposal-name"><span className="dl-num" aria-hidden="true">{i + 1}</span> {p.name}</span>
              <span className="dl-proposal-text">{p.best} {p.tradeoff}</span>
            </label>
          ))}
        </fieldset>
        <div className="dl-row">
          <div role="group" aria-label="Momento da aula" className="dl-moments">
            <span className="dl-group-label" id="dl-m">Momento</span>
            {MOMENTS.map((m, i) => (
              <button key={m.id} type="button" aria-pressed={demo.state.moment === m.id} title={m.detail} onClick={() => demo.actions.goTo(m.id)}>
                <span aria-hidden="true">{i + 1}</span> {m.label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Dispositivo" className="dl-seg">
            {([['mobile', 'Celular'], ['desktop', 'Desktop'], ['both', 'Lado a lado']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)}>{label}</button>
            ))}
          </div>
          <label className="dl-toggle"><input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} /> Preto e branco</label>
          <button type="button" className="dl-reset" onClick={() => demo.actions.goTo('home')}><Icon name="reset" size={16} /> Reiniciar demonstração</button>
        </div>
        <p className="dl-moment-detail" aria-live="polite"><strong>{MOMENTS.find((m) => m.id === demo.state.moment)?.label}:</strong> {MOMENTS.find((m) => m.id === demo.state.moment)?.detail}. Tudo é interativo: edite o código, execute, peça a dica e corrija.</p>
      </section>

      <section id="dl-stage" className={`dl-stage dl-stage-${device}`} aria-label={`Prévia: ${current.name}`} tabIndex={-1}>
        {(device === 'mobile' || device === 'both') && <Frame device="mobile" label={`${current.name} no celular`}>{current.render(demo)}</Frame>}
        {(device === 'desktop' || device === 'both') && <Frame device="desktop" label={`${current.name} no desktop`}>{current.render(demo)}</Frame>}
      </section>

      <section className="dl-reco" aria-labelledby="dl-reco-h">
        <h2 id="dl-reco-h">Recomendação para o CodeCK: Manual de campo</h2>
        <p>Estudar no CodeCK é, na maior parte do tempo, ler uma explicação curta e responder exercícios objetivos: dos 1.213 exercícios do catálogo, só 77 são de programa. A pergunta que o estudante faz ao voltar é "onde eu estava e o que eu precisava entender ali". O Manual responde as duas coisas de uma vez: a marca de leitura leva ao exercício exato, e o texto, o exemplo anotado e o fluxograma continuam ao alcance sem trocar de aba. Isso também funciona para a revisão espaçada e para quem estuda em sessões curtas no celular.</p>
        <p>Da Bancada, vale levar o atalho "ir para a linha" e a comparação esperado/obtido para os exercícios de código. Da Oficina, vale reservar o visor do Zolack para a dica de depuração e a celebração de conclusão. Assim o mascote aparece com função e não como enfeite. A Bancada seria a melhor escolha se o CodeCK fosse um produto só de prática de código; a Oficina, se a prioridade fosse marca antes de leitura.</p>
        <table className="dl-table">
          <caption className="dl-sr">Resumo das três propostas</caption>
          <thead><tr><th scope="col">Proposta</th><th scope="col">Faz melhor</th><th scope="col">Concessão</th></tr></thead>
          <tbody>{PROPOSALS.map((p) => <tr key={p.id}><th scope="row">{p.name}</th><td>{p.best}</td><td>{p.tradeoff}</td></tr>)}</tbody>
        </table>
        <p className="dl-note">Ícones: família própria desenhada para esta etapa (grade de 24, traço de 1,75), sempre com nome acessível no controle. Mascote: os cinco GIFs originais aprovados, com quadro parado do próprio GIF no movimento reduzido. Fontes empacotadas no app (funcionam offline): Newsreader e IBM Plex Mono no Manual, IBM Plex Sans Condensed e JetBrains Mono na Bancada, Chakra Petch e JetBrains Mono na Oficina.</p>
      </section>
    </div>
  );
}
