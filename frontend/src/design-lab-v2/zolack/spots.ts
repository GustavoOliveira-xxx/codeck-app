import type { ClipId } from './clipData';

/** Momentos do app em que o Zolack pode aparecer e as opções de cada um (nenhum, GIF ou 3D). */
export type ZSpot = 'home' | 'error' | 'hint' | 'correct' | 'complete' | 'milestone' | 'freeze';
export type GifMove = 'wave' | 'think' | 'celebrate' | 'idle' | 'heart';
export type ZOption = { id: string; label: string; kind: 'none' | 'gif' | '3d'; clip?: ClipId; gif?: GifMove };

export const Z_SPOTS: { id: ZSpot; label: string; detail: string; options: ZOption[] }[] = [
  { id: 'home', label: 'Abrir o app (Aprender)', detail: 'Cumprimento curto ao chegar.', options: [
    { id: 'nenhum', label: 'Nenhum', kind: 'none' },
    { id: 'gif-aceno', label: 'GIF acenando', kind: 'gif', gif: 'wave' },
    { id: '3d-aceno', label: '3D aceno', kind: '3d', clip: 'aceno' },
    { id: '3d-deploy', label: '3D deploy (teletransporte)', kind: '3d', clip: 'deploy' },
  ] },
  { id: 'error', label: 'Erro', detail: 'Logo depois de verificar uma resposta errada.', options: [
    { id: 'nenhum', label: 'Nenhum', kind: 'none' },
    { id: 'gif-pensando', label: 'GIF pensando', kind: 'gif', gif: 'think' },
    { id: '3d-bug', label: '3D pega o bug', kind: '3d', clip: 'bug' },
  ] },
  { id: 'hint', label: 'Dica', detail: 'Quando o estudante pede uma dica.', options: [
    { id: 'gif-pensando', label: 'GIF pensando', kind: 'gif', gif: 'think' },
    { id: '3d-pista', label: '3D pista (aponta)', kind: '3d', clip: 'pista' },
    { id: '3d-varredura', label: '3D varredura com a lente', kind: '3d', clip: 'varredura' },
  ] },
  { id: 'correct', label: 'Acerto na depuração', detail: 'Resposta aceita no exercício de achar o bug.', options: [
    { id: 'nenhum', label: 'Nenhum (o código se conserta sozinho)', kind: 'none' },
    { id: 'gif-coracao', label: 'GIF coração', kind: 'gif', gif: 'heart' },
    { id: '3d-raio', label: '3D raio compilador', kind: '3d', clip: 'raio' },
  ] },
  { id: 'complete', label: 'Aula concluída', detail: 'Na tela de conclusão.', options: [
    { id: 'nenhum', label: 'Nenhum', kind: 'none' },
    { id: 'gif-comemora', label: 'GIF comemorando', kind: 'gif', gif: 'celebrate' },
    { id: '3d-compilar', label: '3D compilar', kind: '3d', clip: 'compilar' },
  ] },
  { id: 'milestone', label: 'Marco de ofensiva', detail: 'Uma vez por marco (7, 14, 30 dias...).', options: [
    { id: 'gif-comemora', label: 'GIF comemorando', kind: 'gif', gif: 'celebrate' },
    { id: '3d-marco', label: '3D salto do marco', kind: '3d', clip: 'marco' },
  ] },
  { id: 'freeze', label: 'Proteção usada', detail: 'Quando uma proteção cobriu um dia sem estudo.', options: [
    { id: 'nenhum', label: 'Nenhum', kind: 'none' },
    { id: 'gif-parado', label: 'GIF atento', kind: 'gif', gif: 'idle' },
    { id: '3d-escudo', label: '3D escudo', kind: '3d', clip: 'escudo' },
  ] },
];

export type ZConfig = Record<ZSpot, string>;
export const Z_DEFAULT: ZConfig = { home: 'gif-aceno', error: 'gif-pensando', hint: 'gif-pensando', correct: '3d-raio', complete: 'gif-comemora', milestone: '3d-marco', freeze: '3d-escudo' };
export const Z_ALL_3D: ZConfig = { home: '3d-deploy', error: '3d-bug', hint: '3d-varredura', correct: '3d-raio', complete: '3d-compilar', milestone: '3d-marco', freeze: '3d-escudo' };
export const Z_ALL_GIF: ZConfig = { home: 'gif-aceno', error: 'gif-pensando', hint: 'gif-pensando', correct: 'gif-coracao', complete: 'gif-comemora', milestone: 'gif-comemora', freeze: 'gif-parado' };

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
