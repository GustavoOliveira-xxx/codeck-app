/**
 * Ofensiva do lab com as mesmas regras da V1 (porte fiel de StreakService.compute no backend):
 * saldo inicial e máximo de 2 proteções; uma proteção é consumida por dia passado sem estudo enquanto há sequência;
 * repõe uma depois de 7 dias estudados com saldo abaixo do máximo; dia protegido mantém a sequência sem contar como
 * estudado; hoje sem estudo ainda não quebra a sequência. Os dados são de demonstração e vivem só na memória da página.
 */
export const RULES = { initialFreezes: 2, maxFreezes: 2, refillAfterDays: 7 };
export const MILESTONES = [7, 14, 30, 50, 100, 365];

export type Streak = { current: number; best: number; freezes: number; studiedToday: boolean; protectedDays: string[]; today: string };

const DAY = 86400000;
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toISO(new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY));

export function compute(studied: Set<string>, today: string, cfg = RULES): Streak {
  let balance = cfg.initialFreezes;
  if (studied.size === 0) return { current: 0, best: 0, freezes: balance, studiedToday: false, protectedDays: [], today };
  const sorted = [...studied].sort();
  let streak = 0, best = 0, sinceRefill = 0;
  const protectedDays: string[] = [];
  const end = sorted[sorted.length - 1] > today ? sorted[sorted.length - 1] : today;
  for (let d = sorted[0]; d <= end; d = addDays(d, 1)) {
    if (studied.has(d)) {
      streak++;
      best = Math.max(best, streak);
      if (balance < cfg.maxFreezes) {
        sinceRefill++;
        if (sinceRefill >= cfg.refillAfterDays) { balance++; sinceRefill = 0; }
      } else {
        sinceRefill = 0;
      }
    } else if (d < today) {
      if (streak > 0 && balance > 0) { balance--; protectedDays.push(d); } else { streak = 0; }
    }
  }
  const cutoff = addDays(today, -30);
  return { current: streak, best, freezes: balance, studiedToday: studied.has(today), protectedDays: protectedDays.filter((p) => p >= cutoff), today };
}

/** Hoje fixo da demonstração, para que capturas e testes sejam reproduzíveis. */
export const DEMO_TODAY = '2026-11-29';

export type ScenarioId = 'pendente' | 'primeira' | 'segunda' | 'protecao' | 'marco';
export type Scenario = { id: ScenarioId; label: string; detail: string; studied: string[]; lessonsToday: number; celebrated: number[] };

/** Dias consecutivos terminando em `last` (inclusive). */
function run(last: string, length: number) {
  return Array.from({ length }, (_, i) => addDays(last, -i));
}

const yesterday = addDays(DEMO_TODAY, -1);
// Histórico comum: um recorde antigo de 21 dias, uma pausa e a sequência atual.
const OLD_RECORD = run(addDays(DEMO_TODAY, -50), 21);

export const SCENARIOS: Scenario[] = [
  {
    id: 'pendente', label: 'Dia pendente', detail: '18 dias seguidos até ontem. Hoje ainda não conta: o ícone fica vazado e o botão chama para a aula.',
    studied: [...OLD_RECORD, ...run(yesterday, 18)], lessonsToday: 0, celebrated: [7, 14],
  },
  {
    id: 'primeira', label: 'Primeira atividade do dia', detail: 'Conclua a aula: o contador passa de 18 para 19 no instante em que a aula é concluída, não antes.',
    studied: [...OLD_RECORD, ...run(yesterday, 18)], lessonsToday: 0, celebrated: [7, 14],
  },
  {
    id: 'segunda', label: 'Segunda aula no mesmo dia', detail: 'O dia já está garantido: concluir outra aula soma XP, mas o contador fica em 19 e a confirmação é discreta.',
    studied: [...OLD_RECORD, ...run(DEMO_TODAY, 19)], lessonsToday: 1, celebrated: [7, 14],
  },
  {
    id: 'protecao', label: 'Uso de uma proteção', detail: 'Ontem ficou sem estudo. Uma proteção cobriu o dia, a sequência continua em 18 e resta 1 proteção.',
    studied: [...OLD_RECORD, ...run(addDays(DEMO_TODAY, -2), 18)], lessonsToday: 0, celebrated: [7, 14],
  },
  {
    id: 'marco', label: 'Marco de 30 dias', detail: '29 dias até ontem. A aula de hoje fecha 30 dias: a comemoração grande acontece uma vez por marco.',
    studied: [...OLD_RECORD, ...run(yesterday, 29)], lessonsToday: 0, celebrated: [7, 14],
  },
];

export type DayState = 'studied' | 'protected' | 'missed' | 'today-pending' | 'today-done' | 'future' | 'before';

/** Últimas `weeks` semanas (segunda a domingo) com o estado de cada dia, para o histórico. */
export function history(studied: Set<string>, s: Streak, weeks = 5): { iso: string; state: DayState }[] {
  const today = new Date(`${s.today}T00:00:00Z`);
  const dow = (today.getUTCDay() + 6) % 7; // 0 = segunda
  const start = addDays(s.today, -dow - (weeks - 1) * 7);
  const first = [...studied].sort()[0] ?? s.today;
  const prot = new Set(s.protectedDays);
  const out: { iso: string; state: DayState }[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    let state: DayState;
    if (d > s.today) state = 'future';
    else if (d === s.today) state = studied.has(d) ? 'today-done' : 'today-pending';
    else if (studied.has(d)) state = 'studied';
    else if (prot.has(d)) state = 'protected';
    else if (d < first) state = 'before';
    else state = 'missed';
    out.push({ iso: d, state });
  }
  return out;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
