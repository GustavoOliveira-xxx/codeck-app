import { lazy, Suspense, useRef, useState } from 'react';
import { Icon } from '../../design-lab/icons';
import { ZGif } from '../ui';
import { CLIP_ORDER, CLIPS, type ClipId } from './clipData';
import type { Zolack3DHandle } from './Zolack3D';
import { capability, NO_WEBGL } from './ZolackMoment';
import { Z_ALL_3D, Z_ALL_GIF, Z_DEFAULT, Z_SPOTS, type ZConfig } from './spots';

const Zolack3D = lazy(() => import('./Zolack3D'));

const GIF_FOR: Record<ClipId, 'think' | 'celebrate' | 'idle' | 'wave' | 'heart'> = {
  raio: 'heart', varredura: 'think', compilar: 'celebrate', bug: 'think', escudo: 'idle', deploy: 'wave', marco: 'celebrate', pista: 'think', aceno: 'wave', repouso: 'idle',
};
const TAGS: Partial<Record<ClipId, string>> = { raio: 'novo', varredura: 'novo', compilar: 'novo', bug: 'novo', escudo: 'novo', deploy: 'novo', aceno: 'novo' };

export function ZolackTheater({ z, setZ }: { z: ZConfig; setZ: (c: ZConfig) => void }) {
  const [cap] = useState(capability);
  const [clip, setClip] = useState<ClipId>('raio');
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [amp, setAmp] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<Zolack3DHandle>(null);
  const def = CLIPS[clip];
  const pick = (c: ClipId) => { setClip(c); setTime(0); if (open && ready) setTimeout(() => ref.current?.play(c), 30); };

  return (
    <div className="zt">
      <div className="zt-main">
        <nav className="zt-list" aria-label="Cenas do Zolack 3D">
          {CLIP_ORDER.map((id) => (
            <button key={id} type="button" className="zt-item" aria-pressed={clip === id} onClick={() => pick(id)}>
              <span className="zt-item-name">{CLIPS[id].short}{TAGS[id] && <span className="zt-new">{TAGS[id]}</span>}</span>
              <span className="zt-item-when">{CLIPS[id].when}</span>
            </button>
          ))}
        </nav>
        <section className="zt-stage" aria-label={`Cena: ${def.label}`}>
          <header className="zt-stage-head">
            <h3>{def.label}</h3>
            <p>{def.when}</p>
          </header>
          <div className="zt-view">
            {open && !failed ? (
              <Suspense fallback={<p className="zs-wait">Carregando o 3D…</p>}>
                <Zolack3D ref={ref} clip={clip} amp={amp} speed={speed} interactive label={`${def.label}. Arraste para girar.`}
                  onReady={() => { setReady(true); ref.current?.play(clip); }}
                  onError={(m) => setFailed(m)}
                  onTime={(t, p) => { setTime(t); setPlaying(p); }} />
              </Suspense>
            ) : (
              <div className="zt-poster">
                <img src={`${import.meta.env.BASE_URL}zolack3d/zolack-full.webp`} alt="Zolack em pose de repouso" loading="lazy" />
                <div className="zt-open">
                  {!cap.ok && <p className="zs-note">Este aparelho usaria o GIF: {cap.reason}</p>}
                  <button type="button" className="lab-btn lab-btn-strong zt-open-btn" onClick={() => setOpen(true)} disabled={cap.reason === NO_WEBGL}>
                    <Icon name="play" size={18} /> {cap.ok ? 'Abrir o palco 3D' : 'Abrir 3D mesmo assim'}
                  </button>
                  <p className="zs-note">Carrega 1,2 MB só agora. Depois, arraste para girar.</p>
                </div>
              </div>
            )}
            {failed && <p className="zs-note">O 3D não abriu ({failed}). Neste caso o app usa o GIF.</p>}
          </div>
          <div className="zt-controls">
            <div className="zs-transport">
              <button type="button" className="lab-btn lab-btn-strong" disabled={!ready} onClick={() => (playing ? ref.current?.pause() : ref.current?.resume())}>
                <Icon name={playing ? 'cross' : 'play'} size={16} /> {playing ? 'Pausar' : 'Tocar'}
              </button>
              <button type="button" className="lab-btn" disabled={!ready} onClick={() => ref.current?.play(clip)}><Icon name="reset" size={16} /> Repetir</button>
              <button type="button" className="lab-btn" disabled={!ready} onClick={() => ref.current?.resetView()}><Icon name="eye" size={16} /> Recentralizar</button>
            </div>
            <label className="zs-scrub">
              <span>Linha do tempo <output>{time.toFixed(2)} s de {def.duration.toFixed(1)} s</output></span>
              <input type="range" min={0} max={def.duration} step={0.01} value={time} disabled={!ready}
                onChange={(e) => { const v = Number(e.target.value); setTime(v); ref.current?.seek(v); }} />
              <span className="zs-beats" aria-hidden="true">{def.beats.map((b) => <i key={b.label} style={{ left: `${(b.t / def.duration) * 100}%` }} />)}</span>
              <span className="zs-beat-list">{def.beats.map((b) => <button type="button" key={b.label} disabled={!ready} onClick={() => { setTime(b.t); ref.current?.seek(b.t); }}>{b.label}</button>)}</span>
            </label>
            <div className="zs-opts">
              <fieldset><legend>Intensidade</legend>
                {[[0.8, 'Suave'], [1, 'Expressivo'], [1.3, 'Exagerado']].map(([v, l]) => <label key={l}><input type="radio" name="zt-amp" checked={amp === v} onChange={() => setAmp(v as number)} /> {l}</label>)}
              </fieldset>
              <fieldset><legend>Ritmo</legend>
                {[[0.5, '0,5×'], [1, '1×'], [1.5, '1,5×']].map(([v, l]) => <label key={l}><input type="radio" name="zt-sp" checked={speed === v} onChange={() => setSpeed(v as number)} /> {l}</label>)}
              </fieldset>
            </div>
          </div>
        </section>
        <aside className="zt-gif">
          <p className="zt-gif-k"><span className="zs-tag zs-tag-gif">GIF</span> Como o GIF resolve</p>
          <ZGif move={GIF_FOR[clip]} size={140} />
          <p className="zs-why">O GIF é leve e funciona em qualquer aparelho. Ele não mira, não carrega energia nem interage com o código: serve de reserva quando o 3D não abre ou o movimento reduzido está ligado.</p>
        </aside>
      </div>

      <section className="zt-spots" aria-labelledby="zt-spots-h">
        <div className="zt-spots-head">
          <h3 id="zt-spots-h">Onde o Zolack aparece na prévia</h3>
          <div className="zt-quick">
            <button type="button" className="lab-btn" onClick={() => setZ(Z_ALL_GIF)}>Tudo em GIF</button>
            <button type="button" className="lab-btn lab-btn-strong" onClick={() => setZ(Z_DEFAULT)}>Recomendado</button>
            <button type="button" className="lab-btn" onClick={() => setZ(Z_ALL_3D)}>Tudo em 3D</button>
          </div>
        </div>
        <p className="lab-lead">Escolha para cada momento. A prévia do Estúdio usa essa configuração: experimente errar, pedir dica e acertar a aula.</p>
        <div className="zt-spot-grid">
          {Z_SPOTS.map((spot) => (
            <fieldset key={spot.id} className="zt-spot">
              <legend>{spot.label}</legend>
              <p>{spot.detail}</p>
              <div className="zt-spot-opts">
                {spot.options.map((o) => (
                  <label key={o.id} className={`zt-opt k-${o.kind}`}>
                    <input type="radio" name={`zs-${spot.id}`} checked={z[spot.id] === o.id} onChange={() => setZ({ ...z, [spot.id]: o.id })} />
                    <span><b>{o.kind === '3d' ? '3D' : o.kind === 'gif' ? 'GIF' : '·'}</b> {o.label.replace(/^(3D|GIF) /, '')}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </section>
    </div>
  );
}
