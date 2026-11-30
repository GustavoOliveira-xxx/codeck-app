import { useEffect, useRef, type CSSProperties } from 'react';
import { Burst, CountUp, Odometer, RollingNumber, Typewriter, useAnim, useStyle } from './motion';

/* Efeitos do catálogo que precisam de JS. Todos são decorativos (aria-hidden) e somem no movimento reduzido. */

const GLYPHS = ['{ }', '</>', ';', '=>', '( )', '#', '[ ]', '&&', '++', '/>'];

/** Decoração da faixa de acerto conforme o estilo escolhido. */
export function CorrectDecor() {
  const st = useStyle('correct');
  if (st === 'reduzido' || st === 'faixa') return null;
  if (st === 'confete') return <Burst count={16} spread={0.7} />;
  if (st === 'onda') return <span className="fx-wave" aria-hidden="true" />;
  if (st === 'carimbo') return <span className="fx-stamp" aria-hidden="true">CORRETO</span>;
  if (st === 'check') return (
    <svg className="fx-check" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23" /><path d="M14 27l8 8 16-17" /></svg>
  );
  if (st === 'compilou') return (
    <p className="fx-term" aria-hidden="true"><span className="fx-term-p">$</span> <Typewriter text="validar receitas.html  ✓ build ok, 0 erros" cps={70} /></p>
  );
  return null;
}

/** Besourinho que anda até a parte errada (estilo de erro "bug"). */
export function CrawlingBug() {
  const st = useStyle('wrong');
  if (st !== 'bug') return null;
  return (
    <svg className="fx-bug" viewBox="0 0 32 32" aria-hidden="true">
      <ellipse cx="16" cy="18" rx="7" ry="9" fill="#e0315f" />
      <circle cx="16" cy="8" r="4.5" fill="#2a1830" />
      <path d="M16 10v17" stroke="#2a1830" strokeWidth="1.5" />
      <g stroke="#2a1830" strokeWidth="1.6" strokeLinecap="round" className="fx-bug-legs">
        <path d="M9 14l-5-3M9 19H3M9 24l-5 3M23 14l5-3M23 19h6M23 24l5 3" />
      </g>
      <circle cx="14.3" cy="7" r="1.1" fill="#8af2b8" /><circle cx="17.7" cy="7" r="1.1" fill="#8af2b8" />
    </svg>
  );
}

/** Barra de progresso do módulo com o estilo escolhido. */
export function ProgressBar({ value, total, label }: { value: number; total: number; label: string }) {
  const st = useStyle('progress');
  const pct = Math.round((value / total) * 100);
  if (st === 'retro') {
    const cells = 12, on = Math.round((value / total) * cells);
    return (
      <div className="pg pg-retro" role="img" aria-label={label}>
        <code>[{Array.from({ length: cells }, (_, i) => <span key={i} className={i < on ? 'on' : ''} style={{ '--i': i } as CSSProperties}>{i < on ? '#' : '.'}</span>)}] {pct}%</code>
      </div>
    );
  }
  if (st === 'segmentos') {
    return (
      <div className="pg pg-seg" role="img" aria-label={label}>
        {Array.from({ length: total }, (_, i) => <span key={i} className={i < value ? 'on' : ''} style={{ '--i': i } as CSSProperties} />)}
      </div>
    );
  }
  return (
    <div className={`pg pg-bar pg-${st}`} role="img" aria-label={label}>
      <span className="pg-fill" style={{ '--to': `${pct}%`, '--from': `${Math.round(((value - 1) / total) * 100)}%` } as CSSProperties} />
    </div>
  );
}

/** Número do XP conforme o estilo (contagem, orbes voando, número saltando). */
export function XpNumber({ value, run }: { value: number; run: boolean }) {
  const st = useStyle('xp');
  if (st === 'contagem') return <>+<CountUp to={value} run={run} /> XP</>;
  return (
    <span className={`xpn xpn-${st}`}>
      {st === 'moedas' && run && <span className="fx-orbs" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</span>}
      +{value} XP
    </span>
  );
}

/** Contador da ofensiva conforme o estilo (rolar, chama, odômetro, clarão). */
export function StreakNumber({ value }: { value: number }) {
  const st = useStyle('streak');
  if (st === 'odometro') return <Odometer value={value} />;
  return <RollingNumber value={value} />;
}

/** Decoração que acompanha o ícone quando o contador muda. */
export function StreakFlourish({ on }: { on: boolean }) {
  const st = useStyle('streak');
  if (!on) return null;
  if (st === 'chama') return <Burst count={12} spread={0.45} />;
  if (st === 'flare') return <span className="fx-flare" aria-hidden="true" />;
  return null;
}

/** Comemoração do fim de aula (camada sobre a tela inteira da proposta). */
export function Celebration({ run }: { run: boolean }) {
  const st = useStyle('celebrate');
  if (!run || st === 'reduzido') return null;
  if (st === 'confete') return <div className="fx-layer"><Burst count={34} spread={1.6} /></div>;
  if (st === 'fogos') return <Fireworks />;
  if (st === 'chuva') return <CodeRain />;
  if (st === 'chaves') return <GlyphBurst />;
  if (st === 'raio') return <Rays />;
  return null;
}

function GlyphBurst() {
  const a = useAnim();
  const k = a.level === 'exagerado' ? 1.4 : a.level === 'suave' ? 0.7 : 1;
  return (
    <div className="fx-layer" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => {
        const ang = (i / 22) * Math.PI * 2;
        const d = (120 + (i * 29) % 90) * k;
        return <span key={i} className={`fx-glyph g${i % 3}`} style={{ '--x': `${Math.cos(ang) * d}px`, '--y': `${Math.sin(ang) * d - 60}px`, '--r': `${(i * 67) % 360 - 180}deg`, animationDelay: `${(i % 6) * 30}ms` } as CSSProperties}>{GLYPHS[i % GLYPHS.length]}</span>;
      })}
    </div>
  );
}

function Rays() {
  return (
    <div className="fx-layer fx-rays" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg`, animationDelay: `${i * 35}ms` } as CSSProperties} />)}
    </div>
  );
}

/** Canvas temporário (cerca de 2 s) que cobre a proposta. */
function useCanvasFx(draw: (g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => boolean) {
  const ref = useRef<HTMLCanvasElement>(null);
  const a = useAnim();
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    g.scale(dpr, dpr);
    let raf = 0, last = performance.now();
    const t0 = last;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * a.speed;
      last = now;
      const alive = draw(g, w, h, ((now - t0) / 1000) * a.speed, dt);
      if (alive) raf = requestAnimationFrame(loop);
      else g.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

const COLORS = ['#ffd36a', '#b69cff', '#8af2b8', '#ff8fb1', '#9fe7ff'];

function Fireworks() {
  const a = useAnim();
  const shells = useRef<{ x: number; y: number; vy: number; ty: number; c: string; boom: boolean; parts: { x: number; y: number; vx: number; vy: number; life: number }[] }[]>([]);
  const ref = useCanvasFx((g, w, h, t, dt) => {
    const n = a.level === 'exagerado' ? 6 : a.level === 'suave' ? 3 : 4;
    if (shells.current.length < n && t > shells.current.length * 0.22) {
      const i = shells.current.length;
      shells.current.push({ x: w * (0.2 + ((i * 0.37) % 0.6)), y: h, vy: -h * 1.4, ty: h * (0.18 + (i % 3) * 0.1), c: COLORS[i % COLORS.length], boom: false, parts: [] });
    }
    g.clearRect(0, 0, w, h);
    let alive = t < 0.8;
    for (const s of shells.current) {
      if (!s.boom) {
        s.y += s.vy * dt; s.vy += h * 0.9 * dt;
        g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, 3, 0, 7); g.fill();
        if (s.y <= s.ty || s.vy >= 0) {
          s.boom = true;
          for (let k = 0; k < 46; k++) { const an = (k / 46) * Math.PI * 2; const sp = 90 + (k % 5) * 30; s.parts.push({ x: s.x, y: s.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 1 }); }
        }
        alive = true;
      }
      for (const p of s.parts) {
        if (p.life <= 0) continue;
        alive = true;
        p.life -= dt * 0.8; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.vx *= 0.985;
        g.globalAlpha = Math.max(0, p.life); g.fillStyle = s.c; g.fillRect(p.x, p.y, 3, 3);
      }
      g.globalAlpha = 1;
    }
    return alive;
  });
  return <canvas ref={ref} className="fx-canvas" aria-hidden="true" />;
}

function CodeRain() {
  const drops = useRef<{ x: number; y: number; v: number; ch: string; c: string }[]>([]);
  const ref = useCanvasFx((g, w, h, t, dt) => {
    if (!drops.current.length) {
      const cols = Math.floor(w / 18);
      for (let i = 0; i < cols; i++) drops.current.push({ x: i * 18 + 4, y: -Math.random() * h * 0.6, v: 260 + Math.random() * 260, ch: '', c: COLORS[i % COLORS.length] });
    }
    g.clearRect(0, 0, w, h);
    const fade = t > 1.4 ? Math.max(0, 1 - (t - 1.4) / 0.6) : 1;
    g.font = '700 15px "JetBrains Mono", monospace';
    for (const d of drops.current) {
      d.y += d.v * dt;
      for (let k = 0; k < 6; k++) {
        g.globalAlpha = fade * (1 - k / 6) * 0.9;
        g.fillStyle = k === 0 ? '#ffffff' : d.c;
        g.fillText('{}<>/;=#01'[(Math.floor(d.y / 18) + k) % 10], d.x, d.y - k * 18);
      }
    }
    g.globalAlpha = 1;
    return t < 2.0;
  });
  return <canvas ref={ref} className="fx-canvas" aria-hidden="true" />;
}
