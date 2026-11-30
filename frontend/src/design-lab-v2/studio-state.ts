import type { BgIntensity, BgKind } from './backgrounds/Backgrounds';
import { DEFAULT_ANIM, decodeAnim, encodeAnim, type Anim } from './motion';
import type { Moment } from './engine';
import type { ScenarioId } from './streak';
import { decodeZ, encodeZ, Z_ALL_3D, Z_ALL_GIF, Z_DEFAULT, type ZConfig } from './zolack/spots';

export type ProposalId = 'manual' | 'bancada' | 'oficina' | 'trilha' | 'terminal' | 'arcade';
export type Tab = 'estudio' | 'animacoes' | 'zolack' | 'ofensiva' | 'escolha';
export type Device = 'mobile' | 'desktop' | 'both';

export type Look = { p: ProposalId; pal: string; btn: string; corner: string; text: string; bg: BgKind; bgi: BgIntensity; calm: boolean };
export type Studio = Look & { anim: Anim; z: ZConfig };

export const DEFAULT_STUDIO: Studio = {
  p: 'manual', pal: 'ametista', btn: 'espesso', corner: 'arredondado', text: 'normal', bg: 'aurora', bgi: 'suave', calm: true,
  anim: DEFAULT_ANIM, z: Z_DEFAULT,
};

export type Preset = { id: string; name: string; detail: string; recommended?: boolean; studio: Studio };

const A = (s: Partial<Anim['s']>, level: Anim['level'] = 'expressivo', speed = 1): Anim => ({ s: { ...DEFAULT_ANIM.s, ...s }, level, speed, reduced: false });

/** Combinações prontas: aplicam interface, fundo, animações e Zolack de uma vez. */
export const PRESETS: Preset[] = [
  {
    id: 'foco', name: 'Foco no estudo', recommended: true,
    detail: 'Leitura confortável, erro calmo e comemoração grande só no fim. O fundo se acalma durante a aula.',
    studio: { ...DEFAULT_STUDIO, anim: A({ press: 'espesso', select: 'brilho', correct: 'check', wrong: 'balancar', hint: 'holofote', progress: 'brilho', xp: 'moedas', streak: 'chama', celebrate: 'confete', transition: 'deslizar', enter: 'cascata', mascot: 'pular' }) },
  },
  {
    id: 'duolingo', name: 'Duolingo total',
    detail: 'Trilha de aulas, tudo pulando, confete e fogos. O máximo de energia.',
    studio: { p: 'trilha', pal: 'ametista', btn: 'espesso', corner: 'arredondado', text: 'normal', bg: 'simbolos', bgi: 'medio', calm: true,
      anim: A({ press: 'mola', select: 'levantar', correct: 'confete', wrong: 'tremer', hint: 'lampada', progress: 'segmentos', xp: 'moedas', streak: 'chama', celebrate: 'fogos', transition: 'deslizar', enter: 'pop', mascot: 'pular' }, 'exagerado'),
      z: Z_ALL_3D },
  },
  {
    id: 'hacker', name: 'Hacker noturno',
    detail: 'Terminal verde, chuva de código, glitch no erro e "build ok" no acerto.',
    studio: { p: 'terminal', pal: 'matrix', btn: 'neon', corner: 'reto', text: 'normal', bg: 'codigo', bgi: 'medio', calm: true,
      anim: A({ press: 'afundar', select: 'tecla', correct: 'compilou', wrong: 'glitch', hint: 'digitacao', progress: 'retro', xp: 'contagem', streak: 'odometro', celebrate: 'chuva', transition: 'varredura', enter: 'cascata', mascot: 'aparecer' }),
      z: { ...Z_ALL_3D, home: '3d-deploy', hint: '3d-varredura' } },
  },
  {
    id: 'arcade', name: 'Fliperama',
    detail: 'HUD neon, botões pixel, grade synthwave e chaves de código explodindo.',
    studio: { p: 'arcade', pal: 'synthwave', btn: 'pixel', corner: 'reto', text: 'normal', bg: 'grade', bgi: 'intenso', calm: false,
      anim: A({ press: 'pop', select: 'carimbo', correct: 'carimbo', wrong: 'tremer', hint: 'scanner', progress: 'segmentos', xp: 'saltando', streak: 'flare', celebrate: 'chaves', transition: 'zoom', enter: 'pop', mascot: 'pular' }, 'exagerado', 1.4),
      z: Z_ALL_3D },
  },
  {
    id: 'oficina', name: 'Oficina do Zolack',
    detail: 'O Zolack em 3D em todos os momentos: deploy, pega o bug, varredura, raio, compilar, marco e escudo.',
    studio: { p: 'oficina', pal: 'ametista', btn: 'espesso', corner: 'arredondado', text: 'normal', bg: 'circuito', bgi: 'medio', calm: true,
      anim: A({ correct: 'onda', wrong: 'bug', hint: 'scanner', celebrate: 'raio', streak: 'flare', xp: 'moedas', progress: 'brilho', select: 'pulso' }),
      z: Z_ALL_3D },
  },
  {
    id: 'bancada', name: 'Bancada serena',
    detail: 'Ferramenta de código com galáxia ao fundo, botões em pílula e sublinhado do compilador no erro.',
    studio: { p: 'bancada', pal: 'galaxia', btn: 'pilula', corner: 'arredondado', text: 'normal', bg: 'constelacao', bgi: 'suave', calm: true,
      anim: A({ press: 'pop', select: 'brilho', correct: 'compilou', wrong: 'ondulado', hint: 'scanner', progress: 'liso', xp: 'contagem', streak: 'odometro', celebrate: 'chaves', transition: 'desvanecer', enter: 'cascata', mascot: 'deslizar' }, 'suave'),
      z: { ...Z_DEFAULT, hint: '3d-varredura' } },
  },
  {
    id: 'brasa', name: 'Brasa',
    detail: 'Paleta quente, fluxo binário e comemoração com fogos. Energia sem neon.',
    studio: { p: 'manual', pal: 'brasa', btn: 'espesso', corner: 'arredondado', text: 'normal', bg: 'binario', bgi: 'suave', calm: true,
      anim: A({ press: 'geleia', select: 'levantar', correct: 'onda', wrong: 'anel', hint: 'lampada', progress: 'brilho', xp: 'saltando', streak: 'flare', celebrate: 'fogos', transition: 'cortina', enter: 'cascata', mascot: 'pular' }),
      z: Z_DEFAULT },
  },
  {
    id: 'minimo', name: 'Mínimo e acessível',
    detail: 'Alto contraste, texto grande, sem fundo e movimento reduzido. O significado fica no texto e nos ícones.',
    studio: { p: 'manual', pal: 'contraste', btn: 'espesso', corner: 'arredondado', text: 'grande', bg: 'nenhum', bgi: 'suave', calm: true,
      anim: { ...DEFAULT_ANIM, reduced: true }, z: Z_ALL_GIF },
  },
];

const PIDS: ProposalId[] = ['manual', 'bancada', 'oficina', 'trilha', 'terminal', 'arcade'];
const TABS: Tab[] = ['estudio', 'animacoes', 'zolack', 'ofensiva', 'escolha'];

export type HashState = { tab: Tab; studio: Studio; d: Device; m: Moment | null; s: ScenarioId | null; full: boolean; bw: boolean };

export function readHash(): HashState {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const st: Studio = { ...DEFAULT_STUDIO };
  const p = h.get('p') as ProposalId; if (PIDS.includes(p)) st.p = p;
  for (const k of ['pal', 'btn', 'corner', 'text', 'bg', 'bgi'] as const) { const v = h.get(k); if (v) (st as any)[k] = v; }
  if (h.has('calm')) st.calm = h.get('calm') !== '0';
  st.anim = decodeAnim(h.get('a')) ?? st.anim;
  st.z = decodeZ(h.get('z')) ?? st.z;
  const tab = h.get('tab') as Tab;
  return {
    tab: TABS.includes(tab) ? tab : 'estudio',
    studio: st,
    d: (['mobile', 'desktop', 'both'].includes(h.get('d') || '') ? h.get('d') : 'both') as Device,
    m: (h.get('m') as Moment) || null,
    s: (h.get('s') as ScenarioId) || null,
    full: h.get('full') === '1',
    bw: h.get('bw') === '1',
  };
}

export function studioParams(st: Studio) {
  return { p: st.p, pal: st.pal, btn: st.btn, corner: st.corner, text: st.text, bg: st.bg, bgi: st.bgi, calm: st.calm ? '1' : '0', a: encodeAnim(st.anim), z: encodeZ(st.z) };
}
