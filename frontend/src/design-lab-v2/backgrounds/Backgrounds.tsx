import { useEffect, useRef } from 'react';
import './backgrounds.css';

/**
 * Fundos animados do laboratório de design 2. Todos usam temas de programação e as cores do CodeCK lidas das
 * variáveis CSS do elemento (a paleta pode mudar em tempo real). Um único motor em canvas desenha a cena escolhida
 * e os efeitos de resposta (acerto, erro, comemoração, ofensiva), pausa fora da tela ou com a aba escondida e,
 * com movimento reduzido, desenha um quadro estático e troca os efeitos por um leve clarão de cor.
 */
export type BgKind = 'nenhum' | 'codigo' | 'constelacao' | 'grade' | 'aurora' | 'simbolos' | 'circuito' | 'galaxia' | 'binario';
export type BgIntensity = 'suave' | 'medio' | 'intenso';
export type BgPulse = { kind: 'press' | 'select' | 'correct' | 'wrong' | 'hint' | 'celebrate' | 'streak'; n: number };

export const BACKGROUNDS: { id: BgKind; label: string; detail: string }[] = [
  { id: 'nenhum', label: 'Sem fundo', detail: 'Superfície lisa, sem movimento atrás do conteúdo.' },
  { id: 'codigo', label: 'Chuva de código', detail: 'Símbolos e palavras de código caem devagar em colunas, com rastro.' },
  { id: 'constelacao', label: 'Constelação', detail: 'Nós de uma árvore de código flutuam e se ligam quando ficam perto.' },
  { id: 'grade', label: 'Grade neon', detail: 'Grade em perspectiva anda para a frente até um horizonte dourado.' },
  { id: 'aurora', label: 'Aurora', detail: 'Manchas grandes de roxo e dourado se misturam lentamente.' },
  { id: 'simbolos', label: 'Símbolos', detail: 'Chaves, tags e setas grandes e macias flutuam e giram devagar.' },
  { id: 'circuito', label: 'Circuito', detail: 'Pulsos de luz percorrem trilhas de uma placa de circuito.' },
  { id: 'galaxia', label: 'Galáxia', detail: 'Estrelas em camadas com paralaxe e estrelas cadentes de vez em quando.' },
  { id: 'binario', label: 'Fluxo binário', detail: 'Zeros e uns correm em faixas, com pacotes dourados de dados.' },
];

/* ---------- cores ---------- */

type RGB = [number, number, number];
type Pal = { violet: RGB; violetHi: RGB; gold: RGB; goldTx: RGB; ok: RGB; bad: RGB; bg0: RGB };
const VARS: [keyof Pal, string, string][] = [
  ['violet', '--violet', '#7c3aed'], ['violetHi', '--violet-hi', '#b69cff'], ['gold', '--gold', '#f5b829'], ['goldTx', '--gold-tx', '#ffd36a'],
  ['ok', '--ok', '#4fd18b'], ['bad', '--bad', '#ff7272'], ['bg0', '--bg0', '#0d0914'],
];

function parseColor(s: string, fb: string): RGB {
  const v = (s || '').trim() || fb;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return v === fb ? [0, 0, 0] : parseColor(fb, fb);
}

function readPalette(el: Element): { pal: Pal; sig: string } {
  const cs = getComputedStyle(el);
  const raw = VARS.map(([, name]) => cs.getPropertyValue(name));
  const pal = {} as Pal;
  VARS.forEach(([key, , fb], i) => { pal[key] = parseColor(raw[i], fb); });
  return { pal, sig: raw.join('|') };
}

const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: T[]) => list[(Math.random() * list.length) | 0];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const MONO = "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, monospace";
const ROUND = "'Nunito', system-ui, sans-serif";

/* ---------- cenas ---------- */

type Env = { w: number; h: number; dpr: number; density: number; scale: number; pal: Pal };
type Scene = {
  init(env: Env): void;
  /** dt e t já vêm multiplicados pela velocidade atual. */
  frame(g: CanvasRenderingContext2D, env: Env, dt: number, t: number): void;
  palette?(env: Env): void;
};

const TOKENS = ['<', '>', '{', '}', ';', '/', '=', '(', ')', '[', ']', 'if', 'for', 'div', 'let', '=>', 'fn', '0', '1', '#', '&&', '</>', '++', 'var', '*'];

function codeRain(): Scene {
  type Drop = { x: number; y: number; v: number; toks: string[]; size: number; head: 'g' | 'v' };
  let drops: Drop[] = [];
  const make = (env: Env, y?: number): Drop => {
    const size = Math.round(pick([12, 14, 16]) * env.scale);
    const len = (rnd(5, 9.99) | 0);
    return { x: 0, y: y ?? rnd(-env.h * 0.6, 0), v: rnd(26, 70), toks: Array.from({ length: len }, () => pick(TOKENS)), size: Math.max(7, size), head: Math.random() < 0.35 ? 'g' : 'v' };
  };
  return {
    init(env) {
      const step = 24 * env.scale;
      const cols = Math.max(3, Math.floor(env.w / step));
      const count = Math.min(70, Math.max(3, Math.round(cols * (0.35 + env.density * 0.6))));
      const slots = Array.from({ length: cols }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, count);
      drops = slots.map((c) => { const d = make(env, rnd(-env.h, env.h)); d.x = c * step + step * 0.5; return d; }).sort((a, b) => a.size - b.size);
    },
    frame(g, env, dt) {
      const { pal } = env;
      let font = 0;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const d of drops) {
        const lh = d.size * 1.35;
        d.y += d.v * dt * env.scale;
        if (d.y - d.toks.length * lh > env.h) { const n = make(env); d.y = n.y; d.toks = n.toks; d.v = n.v; d.head = n.head; }
        if (Math.random() < dt * 0.9) d.toks[(Math.random() * d.toks.length) | 0] = pick(TOKENS);
        if (font !== d.size) { g.font = `600 ${d.size}px ${MONO}`; font = d.size; }
        for (let i = 0; i < d.toks.length; i++) {
          const y = d.y - i * lh;
          if (y < -lh || y > env.h + lh) continue;
          const a = i === 0 ? 1 : (1 - i / d.toks.length) * 0.62;
          g.fillStyle = i === 0 ? rgba(d.head === 'g' ? pal.goldTx : pal.violetHi, a) : rgba(pal.violetHi, a);
          g.fillText(d.toks[i], d.x, y);
        }
      }
    },
  };
}

function constellation(): Scene {
  type Node = { x: number; y: number; vx: number; vy: number; r: number; label: string | null; gold: boolean; tw: number };
  let nodes: Node[] = [];
  let D = 120;
  const LABELS = ['fn', 'if', '{}', '<>', 'let', 'for', '=>', '[]', 'div', 'id'];
  return {
    init(env) {
      const n = Math.round(clamp((env.w * env.h) / 5200, 16, 110) * (0.4 + env.density * 0.6));
      D = clamp(Math.min(env.w, env.h) * 0.36, 60, 150);
      nodes = Array.from({ length: n }, () => ({
        x: rnd(0, env.w), y: rnd(0, env.h), vx: rnd(-12, 12), vy: rnd(-12, 12), r: rnd(1.4, 3.2) * env.scale,
        label: Math.random() < 0.12 ? pick(LABELS) : null, gold: Math.random() < 0.25, tw: rnd(0, 6),
      }));
    },
    frame(g, env, dt, t) {
      const { pal, w, h } = env;
      for (const p of nodes) {
        p.x += p.vx * dt * env.scale; p.y += p.vy * dt * env.scale;
        if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
      }
      // Ligações agrupadas em 4 faixas de opacidade: um stroke por faixa.
      const buckets: number[][] = [[], [], [], []];
      const D2 = D * D;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < D2) { const k = Math.min(3, ((1 - Math.sqrt(d2) / D) * 4) | 0); buckets[k].push(a.x, a.y, b.x, b.y); }
        }
      }
      g.lineWidth = 1;
      buckets.forEach((seg, k) => {
        if (!seg.length) return;
        g.strokeStyle = rgba(pal.violetHi, 0.08 + k * 0.1);
        g.beginPath();
        for (let i = 0; i < seg.length; i += 4) { g.moveTo(seg[i], seg[i + 1]); g.lineTo(seg[i + 2], seg[i + 3]); }
        g.stroke();
      });
      g.font = `700 ${Math.max(8, Math.round(11 * env.scale))}px ${MONO}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const p of nodes) {
        const tw = 0.65 + 0.35 * Math.sin(t * 1.6 + p.tw);
        if (p.label) {
          const tw2 = g.measureText(p.label).width + 10 * env.scale, th = 16 * env.scale;
          g.fillStyle = rgba(pal.bg0, 0.75);
          g.strokeStyle = rgba(p.gold ? pal.gold : pal.violetHi, 0.7 * tw);
          g.beginPath();
          g.roundRect?.(p.x - tw2 / 2, p.y - th / 2, tw2, th, th / 2);
          g.fill(); g.stroke();
          g.fillStyle = rgba(p.gold ? pal.goldTx : pal.violetHi, 0.9 * tw);
          g.fillText(p.label, p.x, p.y + 0.5);
        } else {
          g.fillStyle = rgba(p.gold ? pal.goldTx : pal.violetHi, 0.85 * tw);
          g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
        }
      }
    },
  };
}

function neonGrid(): Scene {
  let offset = 0;
  return {
    init() { /* sem estado além do deslocamento */ },
    frame(g, env, dt) {
      const { pal, w, h } = env;
      const hz = h * 0.44, cx = w / 2;
      offset += dt * 0.55;
      // Sol listrado no horizonte.
      const R = Math.min(w, h) * 0.17;
      const sun = g.createLinearGradient(0, hz - R, 0, hz);
      sun.addColorStop(0, rgba(pal.goldTx, 0.55));
      sun.addColorStop(1, rgba(pal.violet, 0.35));
      g.fillStyle = sun;
      g.beginPath(); g.arc(cx, hz, R, Math.PI, 0); g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) {
        const yy = hz - R * (0.08 + i * 0.16), th = R * (0.02 + i * 0.012);
        g.fillRect(cx - R, yy - th / 2, R * 2, th);
      }
      g.globalCompositeOperation = 'source-over';
      // Brilho do horizonte.
      const glow = g.createLinearGradient(0, hz - h * 0.3, 0, hz + 4);
      glow.addColorStop(0, rgba(pal.violet, 0));
      glow.addColorStop(0.75, rgba(pal.violet, 0.18));
      glow.addColorStop(1, rgba(pal.gold, 0.45));
      g.fillStyle = glow;
      g.fillRect(0, hz - h * 0.3, w, h * 0.3 + 4);
      g.strokeStyle = rgba(pal.goldTx, 0.8);
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, hz); g.lineTo(w, hz); g.stroke();
      // Chão: linhas que convergem e linhas que avançam.
      const floor = h - hz;
      const n = Math.round(6 + env.density * 8);
      const spacing = w / n;
      g.lineWidth = 1;
      for (let k = -n * 2; k <= n * 2; k++) {
        const xb = cx + k * spacing * 1.2;
        g.strokeStyle = rgba(pal.violetHi, 0.32 - Math.min(0.2, Math.abs(k) * 0.01));
        g.beginPath(); g.moveTo(cx + k * spacing * 0.04, hz); g.lineTo(xb, h); g.stroke();
      }
      const frac = offset % 1;
      for (let i = 0; i < 16; i++) {
        const z = i + 1 - frac;
        const y = hz + floor / z;
        if (y > h + 2) continue;
        g.strokeStyle = rgba(pal.violetHi, Math.min(0.6, 1.4 / z) * 0.75);
        g.lineWidth = z < 1.6 ? 1.6 : 1;
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
      // Névoa perto do horizonte, na cor do fundo.
      const fog = g.createLinearGradient(0, hz, 0, hz + floor * 0.35);
      fog.addColorStop(0, rgba(pal.bg0, 0.9));
      fog.addColorStop(1, rgba(pal.bg0, 0));
      g.fillStyle = fog;
      g.fillRect(0, hz + 1, w, floor * 0.35);
    },
  };
}

function aurora(): Scene {
  type Blob = { bx: number; by: number; ax: number; ay: number; fx: number; fy: number; ph: number; r: number; c: keyof Pal; a: number };
  let blobs: Blob[] = [];
  return {
    init(env) {
      const M = Math.max(env.w, env.h);
      const cols: (keyof Pal)[] = ['violet', 'violetHi', 'gold', 'violet', 'goldTx'];
      blobs = cols.map((c, i) => ({
        bx: rnd(0.15, 0.85), by: rnd(0.15, 0.85), ax: rnd(0.12, 0.3), ay: rnd(0.1, 0.25), fx: rnd(0.05, 0.12), fy: rnd(0.04, 0.1),
        ph: i * 1.7, r: M * rnd(0.32, 0.55), c, a: c === 'gold' || c === 'goldTx' ? 0.22 : 0.34,
      }));
    },
    frame(g, env, _dt, t) {
      const { pal, w, h } = env;
      g.globalCompositeOperation = 'lighter';
      for (const b of blobs) {
        const x = (b.bx + Math.sin(t * b.fx * 2 + b.ph) * b.ax) * w;
        const y = (b.by + Math.cos(t * b.fy * 2 + b.ph * 1.3) * b.ay) * h;
        const gr = g.createRadialGradient(x, y, 0, x, y, b.r);
        gr.addColorStop(0, rgba(pal[b.c], b.a * (0.6 + env.density * 0.5)));
        gr.addColorStop(1, rgba(pal[b.c], 0));
        g.fillStyle = gr;
        g.fillRect(x - b.r, y - b.r, b.r * 2, b.r * 2);
      }
      g.globalCompositeOperation = 'source-over';
      // Duas fitas finas, como ondas de sinal.
      for (let k = 0; k < 2; k++) {
        g.strokeStyle = rgba(k ? pal.goldTx : pal.violetHi, 0.1);
        g.lineWidth = (k ? 26 : 40) * env.scale;
        g.lineCap = 'round';
        g.beginPath();
        for (let x = -20; x <= w + 20; x += 24) {
          const y = h * (0.35 + k * 0.28) + Math.sin(x * 0.006 + t * (0.35 + k * 0.2) + k) * h * 0.08 + Math.sin(x * 0.013 - t * 0.25) * h * 0.03;
          if (x === -20) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    },
  };
}

function symbols(): Scene {
  const GLYPHS = ['{ }', '</>', ';', '#', '=>', '( )', '[ ]', '&&', '//', '==', 'fn', '</'];
  type Item = { x: number; y: number; size: number; rot: number; vr: number; vy: number; ph: number; glyph: string; c: keyof Pal; a: number };
  let items: Item[] = [];
  const make = (env: Env, y?: number): Item => {
    const s = clamp(Math.min(env.w, env.h) / 600, 0.22, 1.1);
    const c: keyof Pal = Math.random() < 0.3 ? 'gold' : Math.random() < 0.5 ? 'violetHi' : 'violet';
    return {
      x: rnd(0, env.w), y: y ?? env.h + 120 * s, size: rnd(48, 120) * s, rot: rnd(-0.6, 0.6), vr: rnd(-0.18, 0.18), vy: -rnd(6, 16) * s * 1.4,
      ph: rnd(0, 6), glyph: pick(GLYPHS), c, a: rnd(0.14, 0.26),
    };
  };
  return {
    init(env) {
      const n = Math.round(clamp((env.w * env.h) / 22000, 6, 18) * (0.45 + env.density * 0.55));
      items = Array.from({ length: n }, () => make(env, rnd(-50, env.h + 50)));
    },
    frame(g, env, dt, t) {
      const { pal } = env;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      for (const it of items) {
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        if (it.y < -it.size) Object.assign(it, make(env));
        const x = it.x + Math.sin(t * 0.5 + it.ph) * 14 * env.scale;
        const col = pal[it.c];
        g.save();
        g.translate(x, it.y);
        g.rotate(it.rot);
        g.font = `900 ${it.size | 0}px ${ROUND}`;
        // Sombra deslocada para dar volume, como nas ilustrações planas com profundidade.
        g.fillStyle = rgba(mix(col, pal.bg0, 0.55), it.a * 0.9);
        g.fillText(it.glyph, 0, it.size * 0.08);
        g.strokeStyle = rgba(col, it.a * 0.55);
        g.lineWidth = it.size * 0.07;
        g.strokeText(it.glyph, 0, 0);
        g.fillStyle = rgba(col, it.a);
        g.fillText(it.glyph, 0, 0);
        g.restore();
      }
    },
  };
}

function circuit(): Scene {
  type Path = { pts: number[]; cum: number[]; len: number };
  type Pulse = { p: Path; s: number; v: number; gold: boolean };
  let paths: Path[] = [];
  let pulses: Pulse[] = [];
  let layer: HTMLCanvasElement | null = null;
  const build = (env: Env) => {
    const cell = Math.max(10, 26 * env.scale);
    const gw = Math.max(2, Math.floor(env.w / cell)), gh = Math.max(2, Math.floor(env.h / cell));
    const count = Math.round(clamp((env.w * env.h) / 14000, 6, 60) * (0.35 + env.density * 0.65));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    paths = [];
    for (let k = 0; k < count; k++) {
      let gx = (Math.random() * gw) | 0, gy = (Math.random() * gh) | 0;
      let d = pick(dirs);
      const pts = [gx * cell + cell / 2, gy * cell + cell / 2];
      const steps = (rnd(4, 12) | 0);
      for (let s = 0; s < steps; s++) {
        if (Math.random() < 0.35) d = d[0] ? pick([[0, 1], [0, -1]]) : pick([[1, 0], [-1, 0]]);
        const run = (rnd(1, 3.99) | 0);
        const nx = clamp(gx + d[0] * run, 0, gw - 1), ny = clamp(gy + d[1] * run, 0, gh - 1);
        if (nx === gx && ny === gy) continue;
        gx = nx; gy = ny;
        pts.push(gx * cell + cell / 2, gy * cell + cell / 2);
      }
      if (pts.length < 4) continue;
      const cum = [0];
      for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
      paths.push({ pts, cum, len: cum[cum.length - 1] });
    }
    pulses = paths.filter(() => Math.random() < 0.4 + env.density * 0.5).map((p) => ({ p, s: rnd(0, p.len), v: rnd(50, 130), gold: Math.random() < 0.45 }));
  };
  const paint = (env: Env) => {
    layer ??= document.createElement('canvas');
    layer.width = Math.max(1, Math.round(env.w * env.dpr));
    layer.height = Math.max(1, Math.round(env.h * env.dpr));
    const c = layer.getContext('2d')!;
    c.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
    c.clearRect(0, 0, env.w, env.h);
    c.lineWidth = 1.4;
    c.lineJoin = 'round';
    c.strokeStyle = rgba(env.pal.violetHi, 0.22);
    for (const p of paths) {
      c.beginPath();
      c.moveTo(p.pts[0], p.pts[1]);
      for (let i = 2; i < p.pts.length; i += 2) c.lineTo(p.pts[i], p.pts[i + 1]);
      c.stroke();
    }
    for (const p of paths) {
      const n = p.pts.length;
      for (const [x, y] of [[p.pts[0], p.pts[1]], [p.pts[n - 2], p.pts[n - 1]]]) {
        c.fillStyle = rgba(env.pal.bg0, 1);
        c.strokeStyle = rgba(env.pal.gold, 0.45);
        c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fill(); c.stroke();
      }
      c.fillStyle = rgba(env.pal.violetHi, 0.35);
      for (let i = 2; i < n - 2; i += 2) c.fillRect(p.pts[i] - 1.2, p.pts[i + 1] - 1.2, 2.4, 2.4);
    }
  };
  const at = (p: Path, s: number): [number, number] => {
    s = clamp(s, 0, p.len);
    let i = 1;
    while (i < p.cum.length - 1 && p.cum[i] < s) i++;
    const a = p.cum[i - 1], b = p.cum[i], k = b > a ? (s - a) / (b - a) : 0;
    const x0 = p.pts[(i - 1) * 2], y0 = p.pts[(i - 1) * 2 + 1], x1 = p.pts[i * 2], y1 = p.pts[i * 2 + 1];
    return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
  };
  return {
    init(env) { build(env); paint(env); },
    palette(env) { paint(env); },
    frame(g, env, dt) {
      if (layer) g.drawImage(layer, 0, 0, env.w, env.h);
      g.lineCap = 'round';
      for (const q of pulses) {
        q.s += q.v * dt * env.scale;
        if (q.s > q.p.len + 30) { q.p = pick(paths); q.s = 0; }
        const col = q.gold ? env.pal.goldTx : env.pal.violetHi;
        // Rastro em três trechos curtos que seguem as curvas da trilha.
        for (let k = 0; k < 3; k++) {
          const [x0, y0] = at(q.p, q.s - (k + 1) * 10);
          const [x1, y1] = at(q.p, q.s - k * 10);
          g.strokeStyle = rgba(col, 0.75 - k * 0.22);
          g.lineWidth = 2.6 - k * 0.6;
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        }
        const [x, y] = at(q.p, q.s);
        g.fillStyle = rgba(col, 0.25);
        g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = rgba(col, 1);
        g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
      }
    },
  };
}

function galaxy(): Scene {
  type Star = { x: number; y: number; s: number; layer: number; ph: number; tw: number; gold: boolean };
  type Shoot = { x: number; y: number; vx: number; vy: number; age: number; life: number };
  let stars: Star[] = [];
  let shoots: Shoot[] = [];
  let next = 2;
  const SPEED = [3, 8, 18];
  return {
    init(env) {
      const n = Math.round(clamp((env.w * env.h) / 1100, 40, 240) * (0.4 + env.density * 0.6));
      stars = Array.from({ length: n }, () => {
        const layer = Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2;
        return { x: rnd(0, env.w), y: rnd(0, env.h), s: (0.6 + layer * 0.6 + Math.random() * 0.6) * Math.max(0.7, env.scale), layer, ph: rnd(0, 6), tw: rnd(0.8, 2.4), gold: Math.random() < 0.12 };
      });
      shoots = [];
      next = rnd(1, 3);
    },
    frame(g, env, dt, t) {
      const { pal, w, h } = env;
      // Nebulosa muito lenta.
      for (let k = 0; k < 2; k++) {
        const x = w * (0.3 + k * 0.4 + Math.sin(t * 0.03 + k * 2) * 0.08), y = h * (0.35 + k * 0.25), r = Math.max(w, h) * 0.45;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, rgba(k ? pal.gold : pal.violet, k ? 0.08 : 0.16));
        gr.addColorStop(1, rgba(pal.violet, 0));
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
      for (const s of stars) {
        s.x -= SPEED[s.layer] * dt * env.scale;
        if (s.x < -4) { s.x = w + 4; s.y = rnd(0, h); }
        const a = (0.55 + s.layer * 0.2) * (0.55 + 0.45 * Math.sin(t * s.tw + s.ph));
        g.fillStyle = rgba(s.gold ? pal.goldTx : mix(pal.violetHi, [255, 255, 255], 0.5), a);
        if (s.s < 1.6) g.fillRect(s.x, s.y, s.s, s.s);
        else if (s.gold) {
          g.fillRect(s.x - s.s * 1.6, s.y - 0.5, s.s * 3.2, 1);
          g.fillRect(s.x - 0.5, s.y - s.s * 1.6, 1, s.s * 3.2);
        } else { g.beginPath(); g.arc(s.x, s.y, s.s / 2, 0, Math.PI * 2); g.fill(); }
      }
      next -= dt;
      if (next <= 0) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        shoots.push({ x: dir > 0 ? rnd(-0.1, 0.5) * w : rnd(0.5, 1.1) * w, y: rnd(-0.05, 0.35) * h, vx: dir * rnd(380, 560), vy: rnd(160, 260), age: 0, life: rnd(0.7, 1.1) });
        next = rnd(2.5, 6) / (0.5 + env.density);
      }
      shoots = shoots.filter((s) => (s.age += dt) < s.life);
      g.lineCap = 'round';
      for (const s of shoots) {
        s.x += s.vx * dt * env.scale; s.y += s.vy * dt * env.scale;
        const k = 1 - s.age / s.life, len = 0.22;
        const gr = g.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
        gr.addColorStop(0, rgba(pal.goldTx, 0.9 * k));
        gr.addColorStop(1, rgba(pal.goldTx, 0));
        g.strokeStyle = gr;
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * len, s.y - s.vy * len); g.stroke();
      }
    },
  };
}

function binary(): Scene {
  type Lane = { y: number; v: number; off: number; strip: HTMLCanvasElement; sw: number; a: number };
  let lanes: Lane[] = [];
  let laneH = 22;
  let refresh = 0;
  const render = (env: Env, lane: Lane) => {
    const fs = Math.max(8, Math.round(13 * env.scale));
    const cw = fs * 0.85;
    lane.sw = Math.max(env.w, 480) + 40;
    lane.strip.width = Math.round(lane.sw * env.dpr);
    lane.strip.height = Math.round(laneH * env.dpr);
    const c = lane.strip.getContext('2d')!;
    c.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
    c.clearRect(0, 0, lane.sw, laneH);
    c.font = `600 ${fs}px ${MONO}`;
    c.textBaseline = 'middle';
    let packet = 0;
    for (let x = 4; x < lane.sw - cw; x += cw) {
      if (!packet && Math.random() < 0.025) packet = (rnd(5, 10) | 0);
      if (packet) {
        packet--;
        c.fillStyle = rgba(env.pal.goldTx, 0.95);
      } else c.fillStyle = rgba(env.pal.violetHi, Math.random() < 0.15 ? 0.9 : 0.55);
      c.fillText(Math.random() < 0.5 ? '0' : '1', x, laneH / 2);
    }
  };
  return {
    init(env) {
      laneH = Math.max(12, Math.round(22 * env.scale));
      const rows = Math.floor(env.h / laneH);
      const p = 0.3 + env.density * 0.45;
      lanes = [];
      for (let r = 0; r < rows; r++) {
        if (Math.random() > p) continue;
        const lane: Lane = { y: r * laneH, v: rnd(18, 70) * (r % 2 ? -1 : 1), off: rnd(0, 400), strip: document.createElement('canvas'), sw: 0, a: rnd(0.25, 0.75) };
        render(env, lane);
        lanes.push(lane);
      }
    },
    palette(env) { for (const l of lanes) render(env, l); },
    frame(g, env, dt) {
      refresh += dt;
      if (refresh > 0.6 && lanes.length) { refresh = 0; render(env, pick(lanes)); }
      for (const l of lanes) {
        l.off += l.v * dt * env.scale;
        const x0 = -(((l.off % l.sw) + l.sw) % l.sw);
        g.globalAlpha = l.a * (g.canvas as any).__baseAlpha;
        for (let x = x0; x < env.w; x += l.sw) g.drawImage(l.strip, x, l.y, l.sw, laneH);
      }
      g.globalAlpha = (g.canvas as any).__baseAlpha;
    },
  };
}

const SCENES: Record<Exclude<BgKind, 'nenhum'>, () => Scene> = {
  codigo: codeRain, constelacao: constellation, grade: neonGrid, aurora, simbolos: symbols, circuito: circuit, galaxia: galaxy, binario: binary,
};

const LEVEL: Record<BgIntensity, { density: number; speed: number; alpha: number }> = {
  suave: { density: 0.45, speed: 0.6, alpha: 0.42 },
  medio: { density: 0.75, speed: 1, alpha: 0.68 },
  intenso: { density: 1, speed: 1.45, alpha: 0.95 },
};

/* ---------- motor ---------- */

type Wave = { x: number; y: number; c: RGB; age: number; dur: number; max: number; width: number; a: number };
type Part = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; age: number; life: number; c: RGB; glyph: string | null; size: number };

function createEngine(root: HTMLElement, canvas: HTMLCanvasElement, flash: HTMLElement, kind: Exclude<BgKind, 'nenhum'>) {
  const g = canvas.getContext('2d')!;
  const scene = SCENES[kind]();
  let { pal, sig } = readPalette(root);
  const env: Env = { w: 0, h: 0, dpr: 1, density: 0.75, scale: 1, pal };
  let params = { intensity: 'medio' as BgIntensity, calm: false, reduced: false };
  let speed = 1, t = 0, last = 0, raf = 0, palClock = 0;
  let visible = true, ready = false;
  let boost = 0, glitch = 0, glow = 0;
  let waves: Wave[] = [];
  let parts: Part[] = [];
  (canvas as any).__baseAlpha = LEVEL.medio.alpha;

  const targetSpeed = () => LEVEL[params.intensity].speed * (params.calm ? 0.3 : 1);

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (w === env.w && h === env.h && dpr === env.dpr && ready) return;
    env.w = w; env.h = h; env.dpr = dpr;
    env.scale = clamp(Math.min(w, h) / 520, 0.45, 1.15);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scene.init(env);
    ready = true;
    if (params.reduced) drawStatic();
  }

  function drawEffects(dt: number) {
    const { w, h } = env;
    if (glow > 0) {
      glow = Math.max(0, glow - dt / 1.4);
      const k = Math.sin(glow * Math.PI);
      const gr = g.createRadialGradient(w / 2, 0, 0, w / 2, 0, Math.max(w, h) * 0.9);
      gr.addColorStop(0, rgba(pal.goldTx, 0.28 * k));
      gr.addColorStop(1, rgba(pal.gold, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }
    waves = waves.filter((wv) => (wv.age += dt) < wv.dur);
    for (const wv of waves) {
      if (wv.age < 0) continue;
      const p = wv.age / wv.dur, e = 1 - Math.pow(1 - p, 3), r = e * wv.max, a = Math.pow(1 - p, 1.5) * wv.a;
      g.strokeStyle = rgba(wv.c, a);
      g.lineWidth = wv.width * (1 - p) + 1;
      g.beginPath(); g.arc(wv.x, wv.y, r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = rgba(wv.c, a * 0.12);
      g.fill();
    }
    parts = parts.filter((p) => (p.age += dt) < p.life);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of parts) {
      p.vy += 420 * dt;
      p.vx *= Math.pow(0.4, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const a = Math.min(1, (1 - p.age / p.life) * 1.6);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = rgba(p.c, a);
      if (p.glyph) { g.font = `900 ${p.size | 0}px ${ROUND}`; g.fillText(p.glyph, 0, 0); } else g.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      g.restore();
    }
    if (glitch > 0) {
      glitch = Math.max(0, glitch - dt);
      const k = glitch / 0.38;
      for (let i = 0; i < 5; i++) {
        g.fillStyle = rgba(pal.bad, 0.14 * k);
        g.fillRect(0, rnd(0, h), w, rnd(2, 14));
      }
      canvas.style.transform = `translate(${rnd(-6, 6) * k}px, ${rnd(-2, 2) * k}px)`;
      if (glitch === 0) canvas.style.transform = '';
    }
  }

  function frame(dt: number) {
    const base = LEVEL[params.intensity].alpha;
    (canvas as any).__baseAlpha = base;
    g.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
    g.clearRect(0, 0, env.w, env.h);
    g.globalAlpha = base;
    const sdt = dt * speed * (1 + boost);
    t += sdt;
    scene.frame(g, env, sdt, t);
    g.globalAlpha = 1;
    drawEffects(dt);
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    speed += (targetSpeed() - speed) * (1 - Math.exp(-dt / 0.2));
    boost *= Math.exp(-dt / 0.45);
    palClock += dt;
    if (palClock > 1) { palClock = 0; refreshPalette(); }
    if (ready) frame(dt);
  }

  function refreshPalette() {
    const next = readPalette(root);
    if (next.sig === sig) return;
    sig = next.sig; pal = next.pal; env.pal = pal;
    scene.palette?.(env);
    if (params.reduced && ready) drawStatic();
  }

  function drawStatic() {
    if (!ready) return;
    waves = []; parts = []; glitch = 0; glow = 0;
    canvas.style.transform = '';
    const keepT = t;
    t = 6;
    frame(0);
    t = keepT;
  }

  function run() {
    const should = visible && !document.hidden && !params.reduced;
    if (should && !raf) { last = 0; raf = requestAnimationFrame(loop); }
    if (!should && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(root);
  const io = new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); run(); });
  io.observe(root);
  const onVis = () => run();
  document.addEventListener('visibilitychange', onVis);
  resize();

  const flashColor: Record<BgPulse['kind'], [keyof Pal, number]> = {
    press: ['violetHi', 0.05], select: ['violetHi', 0.05], correct: ['ok', 0.12], wrong: ['bad', 0.12], hint: ['goldTx', 0.09], celebrate: ['gold', 0.14], streak: ['gold', 0.12],
  };

  return {
    setParams(next: { intensity: BgIntensity; calm: boolean; reduced: boolean }) {
      const densityChanged = next.intensity !== params.intensity;
      params = next;
      env.density = LEVEL[next.intensity].density;
      canvas.style.opacity = next.calm ? '0.42' : '1';
      if (densityChanged && ready) scene.init(env);
      if (next.reduced) { speed = 0; drawStatic(); } else if (!raf) speed = targetSpeed();
      run();
    },
    pulse(kind: BgPulse['kind']) {
      const [ck, peak] = flashColor[kind];
      flash.style.setProperty('--abg-flash', rgba(pal[ck], 1));
      flash.style.setProperty('--abg-peak', String(peak));
      if (params.reduced) {
        flash.classList.remove('on');
        void flash.offsetWidth;
        flash.classList.add('on');
        return;
      }
      const { w, h } = env;
      const far = Math.hypot(w, h) * 1.05;
      const level = params.intensity === 'intenso' ? 1.3 : params.intensity === 'suave' ? 0.7 : 1;
      const burst = (n: number, glyphs: boolean, cols: RGB[], x = w / 2, y = h * 0.6, power = 1) => {
        for (let i = 0; i < n && parts.length < 160; i++) {
          const ang = rnd(-Math.PI * 0.95, -Math.PI * 0.05), sp = rnd(220, 620) * power * Math.max(0.5, env.scale);
          parts.push({
            x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, rot: rnd(0, 6), vr: rnd(-8, 8), age: 0, life: rnd(1.1, 1.9),
            c: pick(cols), glyph: glyphs && Math.random() < 0.35 ? pick(['{ }', '</>', ';', '=>', '#', '++']) : null,
            size: (glyphs ? rnd(10, 22) : rnd(6, 11)) * Math.max(0.6, env.scale),
          });
        }
      };
      switch (kind) {
        case 'press':
        case 'select':
          waves.push({ x: w / 2, y: h, c: pal.violetHi, age: 0, dur: 0.6, max: Math.min(220, h * 0.5), width: 2, a: 0.35 });
          boost += 0.15;
          break;
        case 'correct':
          waves.push({ x: w / 2, y: h, c: pal.ok, age: 0, dur: 1.1, max: far, width: 10, a: 0.6 });
          waves.push({ x: w / 2, y: h, c: pal.ok, age: -0.16, dur: 1.1, max: far * 0.8, width: 5, a: 0.4 });
          boost += 1.2 * level;
          break;
        case 'wrong':
          glitch = 0.38;
          break;
        case 'hint':
          glow = 1;
          burst(Math.round(8 * level), false, [pal.goldTx, pal.gold], w / 2, h * 0.15, 0.35);
          break;
        case 'celebrate':
          burst(Math.round(70 * level), true, [pal.violetHi, pal.violet, pal.gold, pal.goldTx]);
          waves.push({ x: w / 2, y: h * 0.6, c: pal.goldTx, age: 0, dur: 1.2, max: far, width: 12, a: 0.55 });
          waves.push({ x: w / 2, y: h * 0.6, c: pal.violetHi, age: -0.12, dur: 1.3, max: far, width: 8, a: 0.45 });
          boost += 2 * level;
          break;
        case 'streak':
          waves.push({ x: w / 2, y: h, c: pal.gold, age: 0, dur: 1.2, max: far, width: 10, a: 0.6 });
          burst(Math.round(16 * level), false, [pal.goldTx, pal.gold], w / 2, h * 0.85, 0.7);
          boost += 0.8 * level;
          break;
      }
    },
    destroy() {
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}

/* ---------- componentes ---------- */

type InnerProps = { kind: Exclude<BgKind, 'nenhum'>; intensity: BgIntensity; calm: boolean; pulse?: BgPulse; reduced: boolean; className: string; tag: 'div' | 'span' };

function BgCanvas({ kind, intensity, calm, pulse, reduced, className, tag }: InnerProps) {
  const root = useRef<HTMLElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flash = useRef<HTMLElement | null>(null);
  const engine = useRef<ReturnType<typeof createEngine> | null>(null);
  const params = useRef({ intensity, calm, reduced });
  params.current = { intensity, calm, reduced };
  const lastPulse = useRef(pulse?.n);

  useEffect(() => {
    if (!root.current || !canvas.current || !flash.current) return;
    const e = createEngine(root.current, canvas.current, flash.current, kind);
    e.setParams(params.current);
    engine.current = e;
    return () => { e.destroy(); engine.current = null; };
  }, [kind]);

  useEffect(() => { engine.current?.setParams({ intensity, calm, reduced }); }, [intensity, calm, reduced]);

  useEffect(() => {
    if (!pulse || pulse.n === lastPulse.current) return;
    lastPulse.current = pulse.n;
    engine.current?.pulse(pulse.kind);
  }, [pulse?.n, pulse?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const Tag = tag;
  return (
    <Tag ref={root as any} className={`abg abg-${kind}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <canvas ref={canvas} className="abg-canvas" />
      <span ref={flash as any} className="abg-flash" onAnimationEnd={(e) => e.currentTarget.classList.remove('on')} />
    </Tag>
  );
}

/** Fundo animado absoluto (inset 0, atrás do conteúdo). Coloque o conteúdo por cima com z-index maior. */
export function AnimatedBackground({ kind, intensity, calm = false, pulse, reduced = false, className = '' }: { kind: BgKind; intensity: BgIntensity; calm?: boolean; pulse?: BgPulse; reduced?: boolean; className?: string }) {
  if (kind === 'nenhum') return null;
  return <BgCanvas kind={kind} intensity={intensity} calm={calm} pulse={pulse} reduced={reduced} className={className} tag="div" />;
}

/** Miniatura viva para botões de escolha. Pausa sozinha quando sai da tela. */
export function BackgroundPreview({ kind, label }: { kind: BgKind; label?: string }) {
  return (
    <span className="abg-preview-wrap">
      <span className={`abg-preview${kind === 'nenhum' ? ' is-none' : ''}`}>
        {kind === 'nenhum'
          ? <span className="abg-preview-none">Sem fundo</span>
          : <BgCanvas kind={kind} intensity="medio" calm={false} reduced={false} className="" tag="span" />}
      </span>
      {label && <span className="abg-preview-label">{label}</span>}
    </span>
  );
}
