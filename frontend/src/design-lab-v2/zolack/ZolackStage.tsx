import { lazy, Suspense, useRef, useState } from 'react';
import { Icon } from '../../design-lab/icons';
import { CODE_LINES } from '../engine';
import { StreakIcon } from '../StreakIcon';
import { ZGif } from '../ui';
import { CLIPS, type ClipId } from './clipData';
import type { Zolack3DHandle } from './Zolack3D';
import { capability, NO_WEBGL } from './ZolackMoment';

const Zolack3D = lazy(() => import('./Zolack3D'));

type Place = 'palco' | 'contexto';

const SCENES: { clip: ClipId; title: string; when: string; gif: 'think' | 'celebrate'; gifWhy: string; still: string }[] = [
  {
    clip: 'pista', title: 'Pista de depuração', when: 'Quando o estudante pede uma pista depois de errar. O Zolack se inclina, foca a lente e aponta para a região do documento onde está o problema.',
    gif: 'think', gifWhy: 'O GIF "pensando" diz "vamos olhar juntos", carrega em qualquer aparelho e não disputa atenção com o código. Ele não aponta para um lugar: a região marcada no código precisa fazer esse trabalho.',
    still: 'zolack-bust.webp',
  },
  {
    clip: 'marco', title: 'Marco de ofensiva', when: 'Uma vez por marco (7, 14, 30, 50, 100 e 365 dias). Ele flexiona os joelhos, ganha impulso, salta e abre os braços ao aterrissar.',
    gif: 'celebrate', gifWhy: 'O GIF "comemorando" já tem braços para cima e funciona como fallback. Falta o arco de antecipação e salto, que é o que faz o marco parecer maior do que uma aula concluída.',
    still: 'zolack-full.webp',
  },
];

function Context({ clip, children }: { clip: ClipId; children: React.ReactNode }) {
  if (clip === 'pista') {
    return (
      <div className="zs-ctx zs-ctx-pista">
        <div className="zs-ctx-z">{children}</div>
        <div className="zs-ctx-code" aria-hidden="true">
          {CODE_LINES.map((l, i) => <span key={i} className={i >= 5 && i <= 8 ? 'hot' : ''}><b>{i + 1}</b>{l || ' '}</span>)}
          <i className="zs-ctx-band" />
        </div>
      </div>
    );
  }
  return (
    <div className="zs-ctx zs-ctx-marco">
      <div className="zs-ctx-z">{children}</div>
      <p className="zs-ctx-num" aria-hidden="true"><StreakIcon state="milestone" size={34} /> 30 <small>dias seguidos</small></p>
    </div>
  );
}

function Scene({ def }: { def: (typeof SCENES)[number] }) {
  const [cap] = useState(capability);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [amp, setAmp] = useState<1 | 1.3>(1);
  const [speed, setSpeed] = useState(1);
  const [place, setPlace] = useState<Place>('palco');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<Zolack3DHandle>(null);
  const clip = CLIPS[def.clip];
  const label = `${def.title}: Zolack em 3D. Arraste para girar.`;
  const stage = (
    <div className={`zs-view${place === 'contexto' ? ' is-ctx' : ''}`}>
      {open && !failed ? (
        <Suspense fallback={<p className="zs-wait">Carregando o 3D…</p>}>
          <Zolack3D ref={ref} clip={def.clip} amp={amp} speed={speed} label={label} interactive
            onReady={() => { setReady(true); ref.current?.play(def.clip); }}
            onError={(m) => setFailed(m)}
            onTime={(t, p) => { setTime(t); setPlaying(p); }} />
        </Suspense>
      ) : (
        <div className="zs-poster">
          <img src={`${import.meta.env.BASE_URL}zolack3d/${def.still}`} alt="Zolack em pose de repouso (imagem estática do modelo 3D)" loading="lazy" />
        </div>
      )}
    </div>
  );
  return (
    <article className="zs-scene">
      <header className="zs-head">
        <h3>{def.title}</h3>
        <p>{def.when}</p>
      </header>
      <div className="zs-pair">
        <figure className="zs-3d">
          <figcaption><span className="zs-tag">3D</span> Modelo aprovado, articulado</figcaption>
          {place === 'contexto' ? <Context clip={def.clip}>{stage}</Context> : stage}
          {!open && (
            <div className="zs-open">
              {!cap.ok && <p className="zs-note">Este aparelho usaria o GIF: {cap.reason}</p>}
              <button type="button" className="lab-btn lab-btn-strong" onClick={() => setOpen(true)} disabled={cap.reason === NO_WEBGL}>
                <Icon name="play" size={16} /> {cap.ok ? 'Abrir cena 3D' : 'Abrir 3D mesmo assim'}
              </button>
              <p className="zs-note">Carrega 1,2 MB só ao abrir a cena.</p>
            </div>
          )}
          {failed && <p className="zs-note">O 3D não abriu ({failed}). Neste caso o app usa o GIF ao lado.</p>}
          {open && !failed && (
            <div className="zs-controls">
              <div className="zs-transport">
                <button type="button" className="lab-btn" disabled={!ready} onClick={() => (playing ? ref.current?.pause() : ref.current?.resume())}>
                  <Icon name={playing ? 'cross' : 'play'} size={16} /> {playing ? 'Pausar' : 'Tocar'}
                </button>
                <button type="button" className="lab-btn" disabled={!ready} onClick={() => ref.current?.play(def.clip)}><Icon name="reset" size={16} /> Repetir</button>
                <button type="button" className="lab-btn" disabled={!ready} onClick={() => ref.current?.resetView()}><Icon name="eye" size={16} /> Recentralizar</button>
              </div>
              <label className="zs-scrub">
                <span>Linha do tempo <output>{time.toFixed(2)} s</output></span>
                <input type="range" min={0} max={clip.duration} step={0.01} value={time} disabled={!ready}
                  onChange={(e) => { const v = Number(e.target.value); setTime(v); ref.current?.seek(v); }} />
                <span className="zs-beats" aria-hidden="true">
                  {clip.beats.map((b) => <i key={b.label} style={{ left: `${(b.t / clip.duration) * 100}%` }} title={b.label} />)}
                </span>
                <span className="zs-beat-list">{clip.beats.map((b) => <button type="button" key={b.label} disabled={!ready} onClick={() => { setTime(b.t); ref.current?.seek(b.t); }}>{b.label}</button>)}</span>
              </label>
              <div className="zs-opts">
                <fieldset><legend>Intensidade</legend>
                  <label><input type="radio" name={`amp-${def.clip}`} checked={amp === 1} onChange={() => setAmp(1)} /> Expressivo</label>
                  <label><input type="radio" name={`amp-${def.clip}`} checked={amp === 1.3} onChange={() => setAmp(1.3)} /> Exagerado</label>
                </fieldset>
                <fieldset><legend>Ritmo</legend>
                  <label><input type="radio" name={`sp-${def.clip}`} checked={speed === 0.5} onChange={() => setSpeed(0.5)} /> 0,5×</label>
                  <label><input type="radio" name={`sp-${def.clip}`} checked={speed === 1} onChange={() => setSpeed(1)} /> 1×</label>
                </fieldset>
                <fieldset><legend>Lugar</legend>
                  <label><input type="radio" name={`pl-${def.clip}`} checked={place === 'palco'} onChange={() => setPlace('palco')} /> Palco</label>
                  <label><input type="radio" name={`pl-${def.clip}`} checked={place === 'contexto'} onChange={() => setPlace('contexto')} /> Na tela</label>
                </fieldset>
              </div>
            </div>
          )}
        </figure>
        <figure className="zs-gif">
          <figcaption><span className="zs-tag zs-tag-gif">GIF</span> Como o GIF resolve</figcaption>
          <Context clip={def.clip}><ZGif move={def.gif} size={def.clip === 'marco' ? 150 : 120} /></Context>
          <p className="zs-why">{def.gifWhy}</p>
        </figure>
      </div>
    </article>
  );
}

export function ZolackStage() {
  return (
    <section className="lab-sec" aria-labelledby="zs-h" id="zolack">
      <h2 id="zs-h">Zolack: GIF na maior parte do tempo, 3D nos grandes momentos</h2>
      <p className="lab-lead">O modelo aprovado ganhou 17 articulações (quadril, cintura, pescoço, lente, ombros, punhos, dedos, quadris, joelhos e tornozelos) sem mudar a pose de repouso. Abra a cena, arraste para girar, use a linha do tempo para julgar cada pose e troque o lugar da aparição.</p>
      <div className="zs-map">
        <p><strong>Onde cada um aparece</strong></p>
        <ul>
          <li><ZGif move="wave" size={40} decorative still /> Aprender: aceno curto ao abrir.</li>
          <li><ZGif move="think" size={40} decorative still /> Erro e dica: pensando, ao lado da explicação.</li>
          <li><ZGif move="celebrate" size={40} decorative still /> Aula concluída: comemorando.</li>
          <li><ZGif move="heart" size={40} decorative still /> Acerto na Oficina: coração no visor.</li>
          <li><span className="zs-tag">3D</span> Pista na Oficina e marco de ofensiva.</li>
          <li><Icon name="eye" size={18} /> Leitura e escolha da resposta: sem mascote, espaço para o conteúdo.</li>
        </ul>
      </div>
      {SCENES.map((s) => <Scene key={s.clip} def={s} />)}
    </section>
  );
}
