import type { ZolackMove, ZolackSize } from '../../lib/zolack';

/** Momentos do app em que o Zolack pode aparecer e o GIF de cada um. Só os cinco GIFs originais; sem 3D. */
export type ZSpot = 'home' | 'error' | 'hint' | 'correct' | 'complete' | 'milestone' | 'freeze';
export type GifMove = ZolackMove;
export type ZOption = { id: string; label: string; kind: 'none' | 'gif'; gif?: GifMove };

const NONE: ZOption = { id: 'nenhum', label: 'Nenhum', kind: 'none' };
const g = (id: string, label: string, gif: GifMove): ZOption => ({ id, label, kind: 'gif', gif });

export const Z_SPOTS: { id: ZSpot; label: string; detail: string; size: ZolackSize; options: ZOption[] }[] = [
  { id: 'home', label: 'Abrir o app (Aprender)', detail: 'Cumprimento ao chegar, no cartão de hoje.', size: 'md', options: [
    NONE, g('gif-aceno', 'Acenar', 'wave'), g('gif-repouso', 'Repouso', 'idle'),
  ] },
  { id: 'error', label: 'Erro', detail: 'Ao lado da explicação do erro, sem empurrar o botão.', size: 'sm', options: [
    NONE, g('gif-pensando', 'Pensar', 'think'),
  ] },
  { id: 'hint', label: 'Dica', detail: 'Ao lado do texto da dica.', size: 'sm', options: [
    NONE, g('gif-pensando', 'Pensar', 'think'),
  ] },
  { id: 'correct', label: 'Acerto', detail: 'Ao lado da faixa de resposta certa.', size: 'sm', options: [
    NONE, g('gif-coracao', 'Carinho', 'heart'), g('gif-comemora', 'Comemorar', 'celebrate'),
  ] },
  { id: 'complete', label: 'Aula concluída', detail: 'Na tela de conclusão, onde há mais espaço.', size: 'lg', options: [
    NONE, g('gif-comemora', 'Comemorar', 'celebrate'), g('gif-coracao', 'Carinho', 'heart'),
  ] },
  { id: 'milestone', label: 'Marco de ofensiva', detail: 'Uma vez por marco (7, 14, 30 dias...).', size: 'lg', options: [
    g('gif-comemora', 'Comemorar', 'celebrate'), g('gif-coracao', 'Carinho', 'heart'),
  ] },
  { id: 'freeze', label: 'Proteção usada', detail: 'Ao lado do aviso de que uma proteção cobriu um dia.', size: 'sm', options: [
    NONE, g('gif-repouso', 'Repouso', 'idle'),
  ] },
];

export type ZConfig = Record<ZSpot, string>;
export const Z_DEFAULT: ZConfig = { home: 'gif-aceno', error: 'gif-pensando', hint: 'gif-pensando', correct: 'nenhum', complete: 'gif-comemora', milestone: 'gif-comemora', freeze: 'gif-repouso' };
/** O Zolack em todos os momentos possíveis. */
export const Z_ALL: ZConfig = { ...Z_DEFAULT, correct: 'gif-coracao' };
/** Só cumprimento e comemorações; a aula fica sem personagem. */
export const Z_QUIET: ZConfig = { home: 'gif-aceno', error: 'nenhum', hint: 'nenhum', correct: 'nenhum', complete: 'gif-comemora', milestone: 'gif-comemora', freeze: 'nenhum' };

export function zOption(cfg: ZConfig, spot: ZSpot): ZOption {
  const s = Z_SPOTS.find((x) => x.id === spot)!;
  return s.options.find((o) => o.id === cfg[spot]) ?? s.options[0];
}

const ORDER: ZSpot[] = Z_SPOTS.map((s) => s.id);
export const encodeZ = (c: ZConfig) => ORDER.map((k) => Math.max(0, Z_SPOTS.find((s) => s.id === k)!.options.findIndex((o) => o.id === c[k]))).join('');
export function decodeZ(v: string | null): ZConfig | null {
  if (!v || v.length !== ORDER.length) return null;
  const out = { ...Z_DEFAULT };
  ORDER.forEach((k, i) => { const o = Z_SPOTS.find((s) => s.id === k)!.options[Number(v[i])]; if (o) out[k] = o.id; });
  return out;
}
