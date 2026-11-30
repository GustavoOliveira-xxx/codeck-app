// Motor de demonstração do lab 2. Estado só na memória da página: não chama a API nem grava progresso real.
// As três propostas leem o mesmo estado, então trocar de direção visual mantém o exercício no mesmo ponto.
import { useMemo, useReducer } from 'react';
import data from './lesson.json';
import { compute, DEMO_TODAY, MILESTONES, SCENARIOS, type ScenarioId, type Streak } from './streak';

export const LAB = data as any;
export const LESSON = LAB.lesson as any;
export const EXERCISES: any[] = LESSON.exercises;
export const DEBUG = EXERCISES.find((e) => e.type === 'debug');
export const CODE_LINES: string[] = String(DEBUG.code).split('\n');
const GRADER = LAB.graderResponse as { bugLine: number; correct: string; explanation: any; feedback: Record<string, any> };
export const pt = (t: any) => (typeof t === 'string' ? t : t?.['pt-BR'] ?? '');

export type Moment = 'home' | 'resume' | 'error' | 'hint' | 'correct' | 'done';
export const MOMENTS: { id: Moment; label: string; detail: string }[] = [
  { id: 'home', label: 'Aprender', detail: 'Tela inicial: ofensiva, estado de hoje e a aula para retomar no mesmo bloco' },
  { id: 'resume', label: 'Retomar', detail: 'Aula aberta no exercício 5 de 5, onde você parou' },
  { id: 'error', label: 'Erro', detail: 'Linha certa, correção errada: o olhar vai para as correções e dá para tentar de novo na hora' },
  { id: 'hint', label: 'Dica', detail: 'Dica pedida depois do erro, sem entregar a resposta' },
  { id: 'correct', label: 'Acerto', detail: 'Resposta aceita: faixa verde e botão Continuar' },
  { id: 'done', label: 'Ofensiva', detail: 'Aula concluída: XP e, no instante certo, o contador da ofensiva' },
];

export type Check = { ok: boolean; lineOk: boolean; optionOk: boolean; title: string; body: string; fix: 'line' | 'option' | null };

export type State = {
  screen: 'home' | 'lesson' | 'complete';
  moment: Moment;
  line: number;
  option: string;
  check: Check | null;
  attempts: number;
  hintShown: boolean;
  solved: boolean;
  /** Mostra quem precisa de correção: some quando o estudante muda a parte apontada. */
  gaze: 'line' | 'option' | null;
  scenario: ScenarioId;
  studied: string[];
  lessonsToday: number;
  celebrated: number[];
  /** Valor exibido no contador. Só muda quando a tela de conclusão chega no passo da ofensiva. */
  shownStreak: number;
  pendingStreak: number | null;
  celebration: null | 'milestone' | 'kept' | 'increment';
  panel: boolean;
  notice: string | null;
  fx: { kind: 'press' | 'correct' | 'wrong' | 'celebrate'; n: number };
  xpToday: number;
  /** O código já aparece corrigido (depois do raio ou da animação de conserto). */
  codeFixed: boolean;
};

type Action =
  | { type: 'open' } | { type: 'home' }
  | { type: 'line'; line: number } | { type: 'option'; option: string }
  | { type: 'verify' } | { type: 'retry' } | { type: 'hint' } | { type: 'continue' } | { type: 'extra' }
  | { type: 'commitStreak' }
  | { type: 'goto'; moment: Moment }
  | { type: 'scenario'; id: ScenarioId }
  | { type: 'panel'; open: boolean }
  | { type: 'fx'; kind: State['fx']['kind'] }
  | { type: 'dismissCelebration' }
  | { type: 'showFix' };

function streakOf(s: Pick<State, 'studied'>): Streak {
  return compute(new Set(s.studied), DEMO_TODAY);
}

function scenarioState(id: ScenarioId): Pick<State, 'scenario' | 'studied' | 'lessonsToday' | 'celebrated' | 'shownStreak' | 'pendingStreak' | 'notice' | 'celebration' | 'xpToday'> {
  const sc = SCENARIOS.find((x) => x.id === id)!;
  const st = compute(new Set(sc.studied), DEMO_TODAY);
  return {
    scenario: id, studied: [...sc.studied], lessonsToday: sc.lessonsToday, celebrated: [...sc.celebrated],
    shownStreak: st.current, pendingStreak: null, celebration: null, xpToday: sc.lessonsToday ? 20 : 0,
    notice: st.protectedDays.includes(addDay(DEMO_TODAY, -1)) ? 'Uma proteção cobriu ontem. Sua sequência continua.' : null,
  };
}
const addDay = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const lessonReset = { line: 0, option: '', check: null, attempts: 0, hintShown: false, solved: false, gaze: null, codeFixed: false } as const;

export function initialState(scenario: ScenarioId = 'pendente'): State {
  return { screen: 'home', moment: 'home', ...lessonReset, ...scenarioState(scenario), panel: false, fx: { kind: 'press', n: 0 } };
}

/** Simula a resposta do servidor para a tentativa (a mesma informação que a API devolve depois de corrigir). */
export function grade(line: number, option: string): Check {
  const lineOk = line === GRADER.bugLine;
  const optionOk = option === GRADER.correct;
  if (lineOk && optionOk) return { ok: true, lineOk, optionOk, fix: null, title: 'Correto!', body: pt(GRADER.explanation) };
  if (lineOk) return { ok: false, lineOk, optionOk, fix: 'option', title: 'Linha certa. A correção ainda não.', body: pt(GRADER.feedback[option]) || 'Essa correção não resolve o problema.' };
  if (optionOk) return { ok: false, lineOk, optionOk, fix: 'line', title: 'A correção faz sentido, a linha não.', body: `A linha ${line} está no lugar certo do documento. Procure o elemento que está na parte errada.` };
  return { ok: false, lineOk, optionOk, fix: 'line', title: 'Comece pela linha.', body: `A linha ${line} está no lugar certo. Encontre primeiro o elemento fora do lugar; a correção vem depois.` };
}

export const XP_LESSON = 15;

/** Conclusão de aula: registra o dia (no fuso da conta, aqui o dia fixo da demonstração) e recalcula a ofensiva. */
function complete(s: State): State {
  const before = streakOf(s);
  const studied = s.studied.includes(DEMO_TODAY) ? s.studied : [...s.studied, DEMO_TODAY];
  const after = compute(new Set(studied), DEMO_TODAY);
  const isMilestone = after.current !== before.current && MILESTONES.includes(after.current) && !s.celebrated.includes(after.current);
  return {
    ...s, screen: 'complete', moment: 'done', studied, lessonsToday: s.lessonsToday + 1, xpToday: s.xpToday + XP_LESSON,
    pendingStreak: after.current !== s.shownStreak ? after.current : null,
    celebration: isMilestone ? 'milestone' : after.current !== before.current ? 'increment' : 'kept',
    celebrated: isMilestone ? [...s.celebrated, after.current] : s.celebrated,
    notice: null, panel: false, fx: { kind: 'celebrate', n: s.fx.n + 1 }, codeFixed: true,
  };
}

function reducer(s: State, a: Action): State {
  const bump = (kind: State['fx']['kind']) => ({ kind, n: s.fx.n + 1 });
  switch (a.type) {
    case 'open': return { ...s, screen: 'lesson', moment: s.solved ? 'correct' : 'resume', panel: false };
    case 'home': return { ...s, screen: 'home', moment: 'home', celebration: null, panel: false };
    case 'line': return { ...s, line: a.line, gaze: s.gaze === 'line' ? null : s.gaze, check: s.check?.ok ? s.check : null };
    case 'option': return { ...s, option: a.option, gaze: s.gaze === 'option' ? null : s.gaze, check: s.check?.ok ? s.check : null };
    case 'verify': {
      if (!s.line || !s.option || s.solved) return s;
      const check = grade(s.line, s.option);
      if (check.ok) return { ...s, check, solved: true, gaze: null, moment: 'correct', attempts: s.attempts + 1, fx: bump('correct') };
      return { ...s, check, gaze: check.fix, moment: 'error', attempts: s.attempts + 1, fx: bump('wrong') };
    }
    case 'retry': {
      // Tentar de novo limpa só a parte errada; a parte certa continua marcada.
      if (!s.check || s.check.ok) return s;
      return { ...s, line: s.check.lineOk ? s.line : 0, option: s.check.optionOk ? s.option : '', check: null, moment: s.hintShown ? 'hint' : 'resume' };
    }
    case 'hint': return { ...s, hintShown: true, moment: 'hint' };
    case 'continue': return s.solved ? complete(s) : s;
    case 'extra': return complete({ ...s, solved: true, check: grade(GRADER.bugLine, GRADER.correct), line: GRADER.bugLine, option: GRADER.correct });
    case 'commitStreak': return s.pendingStreak === null ? s : { ...s, shownStreak: s.pendingStreak, pendingStreak: null };
    case 'showFix': return s.solved ? { ...s, codeFixed: true } : s;
    case 'dismissCelebration': return { ...s, celebration: s.celebration === 'milestone' ? 'increment' : s.celebration };
    case 'scenario': return { ...s, ...scenarioState(a.id), ...lessonReset, screen: 'home', moment: 'home', panel: false };
    case 'panel': return { ...s, panel: a.open };
    case 'fx': return { ...s, fx: bump(a.kind) };
    case 'goto': return gotoMoment(s, a.moment);
  }
}

/** Leva o fluxo direto a um momento, refazendo os passos do estudante a partir do cenário atual. */
function gotoMoment(s: State, m: Moment): State {
  const base: State = { ...s, ...scenarioState(s.scenario), ...lessonReset, panel: false };
  const steps: Action[] = [];
  if (m === 'home') return { ...base, screen: 'home', moment: 'home' };
  steps.push({ type: 'open' });
  if (m === 'error' || m === 'hint') steps.push({ type: 'line', line: GRADER.bugLine }, { type: 'option', option: 'b' }, { type: 'verify' });
  if (m === 'hint') steps.push({ type: 'hint' });
  if (m === 'correct' || m === 'done') steps.push({ type: 'line', line: GRADER.bugLine }, { type: 'option', option: GRADER.correct }, { type: 'verify' });
  if (m === 'done') steps.push({ type: 'continue' });
  return steps.reduce(reducer, { ...base, screen: 'home' as const });
}

export type Demo = ReturnType<typeof useDemo>;

export function useDemo(scenario: ScenarioId = 'pendente') {
  const [state, dispatch] = useReducer(reducer, scenario, initialState);
  const actions = useMemo(() => ({
    open: () => dispatch({ type: 'open' }),
    home: () => dispatch({ type: 'home' }),
    pickLine: (line: number) => dispatch({ type: 'line', line }),
    pickOption: (option: string) => dispatch({ type: 'option', option }),
    verify: () => dispatch({ type: 'verify' }),
    retry: () => dispatch({ type: 'retry' }),
    hint: () => dispatch({ type: 'hint' }),
    next: () => dispatch({ type: 'continue' }),
    extraLesson: () => dispatch({ type: 'extra' }),
    commitStreak: () => dispatch({ type: 'commitStreak' }),
    goTo: (moment: Moment) => dispatch({ type: 'goto', moment }),
    setScenario: (id: ScenarioId) => dispatch({ type: 'scenario', id }),
    panel: (open: boolean) => dispatch({ type: 'panel', open }),
    fx: (kind: State['fx']['kind']) => dispatch({ type: 'fx', kind }),
    dismissCelebration: () => dispatch({ type: 'dismissCelebration' }),
    showFix: () => dispatch({ type: 'showFix' }),
  }), []);
  const streak = useMemo(() => streakOf(state), [state.studied]); // eslint-disable-line react-hooks/exhaustive-deps
  return { state, actions, streak };
}

export const FIXED_LINES = ['<!DOCTYPE html>', '<html lang="pt-BR">', '  <head>', '    <meta charset="utf-8">', '    <title>Receitas</title>', '  </head>', '  <body>', '    <h1>Receitas da vó</h1>', '  </body>', '</html>'];

export const NEXT_LESSON = () => pt(LAB.module.lessons[1]?.title);
