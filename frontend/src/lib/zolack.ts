/**
 * Os cinco GIFs originais do Zolack (pasta public/zolack), usados sem conversão. A aparência e os movimentos já estão
 * aprovados: nada de 3D, SVG ou WebP para o personagem. Para quem prefere movimento reduzido, entra um quadro parado
 * extraído do próprio GIF (`stillFrame` é o índice do quadro), salvo em PNG sem perda.
 */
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

/**
 * Larguras de exibição em px CSS: [celular, desktop]. A altura segue a proporção de cada arquivo. Todas ficam abaixo
 * da largura original (cerca de 315 px), então o navegador só reduz; nunca amplia.
 * - sm: ao lado de uma explicação (dica, erro), sem empurrar o botão de continuar para fora da tela;
 * - md: cumprimento (tela Aprender);
 * - lg: comemoração (conclusão da aula, marco), onde há mais espaço.
 */
export type ZolackSize = 'sm' | 'md' | 'lg';
export const ZOLACK_SIZES: Record<ZolackSize, readonly [number, number]> = { sm: [112, 136], md: [160, 200], lg: [200, 240] };
/** Largura a partir da qual vale o tamanho de desktop (a mesma da grade da tela Aprender). */
export const ZOLACK_DESKTOP_MIN = 760;

export function zolackSrc(move: ZolackMove, still: boolean, base = '/') {
  const g = ZOLACK_GIFS[move];
  return `${base}zolack/${g.file}${still ? '-parado.png' : '.gif'}`;
}
