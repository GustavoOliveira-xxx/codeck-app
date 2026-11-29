import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkOffline, normOutput, normText } from './grading';

// Mesmos casos do backend (GradingParityTest): a correção offline concorda com a do servidor.
const file = JSON.parse(readFileSync(resolve(__dirname, '../../../backend/src/test/resources/grading-cases.json'), 'utf8'));

describe('correção offline', () => {
  for (const c of file.cases as any[]) {
    it(`${c.exercise.id} com ${JSON.stringify(c.answer)}`, async () => {
      const ex = { ...c.exercise, offlineKey: c.offlineKey, blanks: c.exercise.blanks?.map((b: any) => ({ caseSensitive: !!b.caseSensitive })) };
      expect(await checkOffline(ex, c.answer)).toBe(c.expected);
    });
  }

  it('normaliza texto e saída como o backend', () => {
    expect(normText('  Dez   Reais ', false)).toBe('dez reais');
    expect(normText(' Int ', true)).toBe('Int');
    expect(normOutput('a  \r\nb\n\n\n')).toBe('a\nb');
  });
});
