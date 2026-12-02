export type ZolackMove = 'wave' | 'think' | 'celebrate' | 'idle' | 'heart';

export type ZolackGif = { file: string; w: number; h: number; frames: number; ms: number; stillFrame: number; label: string };

export const ZOLACK_GIFS: Record<ZolackMove, ZolackGif> = {
  wave: { file: 'acenar', w: 315, h: 311, frames: 16, ms: 1280, stillFrame: 8, label: 'Acenar' },
  think: { file: 'pensar', w: 315, h: 311, frames: 16, ms: 1280, stillFrame: 8, label: 'Pensar' },
  celebrate: { file: 'comemorar', w: 316, h: 324, frames: 16, ms: 1280, stillFrame: 8, label: 'Comemorar' },
  idle: { file: 'repouso', w: 313, h: 313, frames: 16, ms: 1920, stillFrame: 0, label: 'Repouso' },
  heart: { file: 'carinho', w: 316, h: 312, frames: 16, ms: 1280, stillFrame: 9, label: 'Carinho' },
};

export const ZOLACK_MOVES = Object.keys(ZOLACK_GIFS) as ZolackMove[];

export type ZolackSize = 'sm' | 'md' | 'lg';
export const ZOLACK_SIZES: Record<ZolackSize, readonly [number, number]> = { sm: [112, 136], md: [160, 200], lg: [200, 240] };
export const ZOLACK_DESKTOP_MIN = 760;

export function zolackSrc(move: ZolackMove, still: boolean, base = '/') {
  const g = ZOLACK_GIFS[move];
  return `${base}zolack/${g.file}${still ? '-parado.png' : '.gif'}`;
}
