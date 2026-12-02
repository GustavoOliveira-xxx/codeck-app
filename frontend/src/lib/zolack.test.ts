import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ZOLACK_GIFS, ZOLACK_MOVES, ZOLACK_SIZES } from './zolack';

const pub = (f: string) => readFileSync(resolve(__dirname, '../../public/zolack', f));

describe('GIFs do Zolack', () => {
  it.each(ZOLACK_MOVES)('%s: arquivo original com as dimensões declaradas', (move) => {
    const g = ZOLACK_GIFS[move];
    const gif = pub(`${g.file}.gif`);
    expect(gif.subarray(0, 6).toString('latin1')).toBe('GIF89a');
    expect([gif.readUInt16LE(6), gif.readUInt16LE(8)]).toEqual([g.w, g.h]);
  });

  it.each(ZOLACK_MOVES)('%s: quadro parado do mesmo tamanho do GIF', (move) => {
    const g = ZOLACK_GIFS[move];
    const png = pub(`${g.file}-parado.png`);
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([g.w, g.h]);
    expect(g.stillFrame).toBeLessThan(g.frames);
  });

  it('nenhum tamanho de exibição amplia o arquivo', () => {
    const narrowest = Math.min(...ZOLACK_MOVES.map((m) => ZOLACK_GIFS[m].w));
    for (const [mobile, desktop] of Object.values(ZOLACK_SIZES)) {
      expect(mobile).toBeLessThanOrEqual(desktop);
      expect(desktop).toBeLessThan(narrowest);
    }
  });
});
