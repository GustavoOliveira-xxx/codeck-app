// Motor de demonstração do laboratório de design. Estado 100% local (não chama a API, não grava progresso):
// as três propostas leem o mesmo estado e podem repetir o mesmo fluxo quantas vezes quiser.
import { useCallback, useMemo, useReducer, useRef } from 'react';
import data from './lesson.json';

export const LAB = data as any;
export const LESSON = LAB.lesson as any;
export const EXERCISES: any[] = LESSON.exercises;
export const CODE_EXERCISE = EXERCISES.find((e) => e.type === 'code');
export const DEBUG_EXERCISE = EXERCISES.find((e) => e.type === 'debug');
export const pt = (t: any) => (typeof t === 'string' ? t : t?.['pt-BR'] ?? '');

/** Rascunho salvo na última sessão do estudante: a ordem das condições está invertida. */
export const SAVED_CODE = `const input = require('fs').readFileSync(0, 'utf8');
const n = Number(input.trim());

for (let i = 1; i <= n; i++) {
  if (i % 3 === 0) console.log("Fizz");
  else if (i % 5 === 0) console.log("Buzz");
  else if (i % 15 === 0) console.log("FizzBuzz");
  else console.log(i);
}`;

export const FIXED_CODE = `const input = require('fs').readFileSync(0, 'utf8');
const n = Number(input.trim());

for (let i = 1; i <= n; i++) {
  if (i % 15 === 0) console.log("FizzBuzz");
  else if (i % 3 === 0) console.log("Fizz");
  else if (i % 5 === 0) console.log("Buzz");
  else console.log(i);
}`;

export type Moment = 'home' | 'resume' | 'error' | 'hint' | 'fixed' | 'done';
export const MOMENTS: { id: Moment; label: string; detail: string }[] = [
  { id: 'home', label: 'Aprender', detail: 'Voltar para estudar e reconhecer onde parou' },
  { id: 'resume', label: 'Retomar', detail: 'Aula aberta na marca de leitura, com o último rascunho' },
  { id: 'error', label: 'Erro', detail: 'Rascunho executado: saída diverge e a explicação aparece' },
  { id: 'hint', label: 'Dica', detail: 'Dica pedida, sem entregar a resposta' },
  { id: 'fixed', label: 'Correção', detail: 'Condições reordenadas, pronto para conferir' },
  { id: 'done', label: 'Progresso', detail: 'Testes aprovados e progresso atualizado' },
];

export type TestResult = { stdin: string; expected: string; actual: string; pass: boolean; hidden: boolean };
export type Report = {
  status: 'pass' | 'fail' | 'error';
  tests: TestResult[];
  passed: number;
  diff: { testIndex: number; line: number; expected: string; actual: string; iValue: number | null } | null;
  error: { name: string; message: string; line: number | null } | null;
  title: string;
  explanation: string;
  reviewLine: number | null;
  hint: string;
};

export type State = {
  screen: 'home' | 'lesson';
  moment: Moment;
  code: string;
  report: Report | null;
  running: boolean;
  hintShown: boolean;
  solved: boolean;
  focusSignal: number;
  focusLine: number | null;
};

const BASE = { xp: 145, streakBefore: 6, best: 14, freezes: 2, lessonXp: 15 };

export function progressOf(s: State) {
  const done = s.solved;
  return {
    exercisesDone: done ? 5 : 4,
    exercisesTotal: 5,
    xp: BASE.xp + (done ? BASE.lessonXp : 0),
    xpGained: done ? BASE.lessonXp : 0,
    streak: done ? BASE.streakBefore + 1 : BASE.streakBefore,
    studiedToday: done,
    best: BASE.best,
    freezes: BASE.freezes,
    moduleDone: done ? 3 : 2,
    moduleTotal: LAB.module.lessons.length,
    courseDone: done ? 3 : 2,
    courseTotal: LAB.courseLessons,
    reviewsDue: 2,
  };
}

// ---------- execução real no navegador ----------
const normalize = (s: string) => s.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');

// O código do estudante vira o próprio script de um Worker descartável (Blob), sem eval: funciona mesmo com CSP restritiva.
// Erros de sintaxe chegam por onerror; erros de execução, pelo catch. As linhas são ajustadas para o código do estudante.
const PRELUDE = (stdin: string) => [
  'const __out = [];',
  "const __fmt = (a) => a.map((x) => typeof x === 'string' ? x : String(x)).join(' ');",
  "self.console = { log: (...a) => { __out.push(__fmt(a)); if (__out.length > 2000) throw new Error('OUTPUT_LIMIT'); }, error: (...a) => __out.push(__fmt(a)) };",
  `const __stdin = ${JSON.stringify(stdin)};`,
  "self.require = (m) => { if (m === 'fs') return { readFileSync: () => __stdin }; throw new Error(\"Módulo '\" + m + \"' indisponível no navegador\"); };",
  'try {',
];
const EPILOGUE = [
  '',
  "self.postMessage({ ok: true, out: __out.join('\\n') });",
  '} catch (err) {',
  "  const m = String(err && err.stack || '').match(/:(\\d+):\\d+\\)?\\s*$/m) || String(err && err.stack || '').match(/blob:[^\\s)]*:(\\d+):\\d+/);",
  "  self.postMessage({ ok: false, out: __out.join('\\n'), name: err && err.name, message: String(err && err.message || err), line: m ? Number(m[1]) : null });",
  '}',
];

function runOnce(code: string, stdin: string): Promise<any> {
  return new Promise((resolve) => {
    const pre = PRELUDE(stdin);
    const offset = pre.length;
    const url = URL.createObjectURL(new Blob([[...pre, code, ...EPILOGUE].join('\n')], { type: 'text/javascript' }));
    const w = new Worker(url);
    const done = (v: any) => { clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); resolve(v); };
    const fix = (line: number | null) => (line && line > offset ? line - offset : null);
    const t = setTimeout(() => done({ ok: false, name: 'Timeout', message: 'Tempo limite de 2 s', line: null, out: '' }), 2000);
    w.onmessage = (e) => done({ ...e.data, line: fix(e.data.line) });
    w.onerror = (e) => { e.preventDefault(); done({ ok: false, name: /SyntaxError|Unexpected|Invalid|missing/i.test(e.message) ? 'SyntaxError' : 'Error', message: e.message, line: fix(e.lineno), out: '' }); };
  });
}

/** Linha do código que merece revisão: um teste de múltiplo de 3 ou 5 que vem antes do teste de múltiplo de 15. */
export function findOrderLine(code: string): number | null {
  const lines = code.split('\n');
  const both = lines.findIndex((l) => /%\s*15\b|%\s*3\s*===?\s*0\s*&&.*%\s*5|%\s*5\s*===?\s*0\s*&&.*%\s*3/.test(l));
  const single = lines.findIndex((l) => /%\s*(3|5)\s*===?\s*0/.test(l) && !/%\s*15\b|&&/.test(l));
  if (both >= 0 && single >= 0 && single < both) return single + 1;
  return null;
}

const ERROR_TEXT: Record<string, string> = {
  ReferenceError: 'O código usa um nome que não existe naquele ponto. Confira a grafia e se a variável foi declarada antes.',
  TypeError: 'Um valor não é do tipo esperado (por exemplo, chamar algo que não é função).',
  SyntaxError: 'O JavaScript não conseguiu ler o código: falta ou sobra algum símbolo, como parêntese, chave ou aspas.',
  Timeout: 'O programa não terminou a tempo. Provavelmente um laço não chega ao fim: confira a condição e a atualização do contador.',
};

export async function runTests(code: string): Promise<Report> {
  const tests: TestResult[] = [];
  let error: Report['error'] = null;
  for (const [i, t] of (CODE_EXERCISE.tests as any[]).entries()) {
    const r = await runOnce(code, t.stdin);
    if (!r.ok) { error = { name: r.name || 'Error', message: r.message, line: r.line }; tests.push({ stdin: t.stdin, expected: t.expected, actual: r.out, pass: false, hidden: i > 0 }); break; }
    tests.push({ stdin: t.stdin, expected: t.expected, actual: r.out, pass: normalize(r.out) === normalize(t.expected), hidden: i > 0 });
  }
  const passed = tests.filter((t) => t.pass).length;
  // Dica contextual quando o motor reconhece o erro; senão, a dica do próprio exercício.
  const orderBug = findOrderLine(code) !== null;
  const hint = orderBug
    ? 'Num `if/else`, a primeira condição verdadeira vence e as outras nem são testadas. Um número múltiplo de 15 também é múltiplo de 3 e de 5, então o caso mais específico precisa vir **primeiro**.'
    : pt(CODE_EXERCISE.hint) || 'Compare a saída esperada com a obtida linha a linha e procure a primeira diferença.';
  if (error) {
    return { status: 'error', tests, passed, diff: null, error, title: error.name === 'Timeout' ? 'O programa não terminou' : `Erro ao executar (${error.name})`,
      explanation: (ERROR_TEXT[error.name] || 'O programa parou com um erro.') + (error.line ? ` Veja a linha ${error.line}.` : ''), reviewLine: error.line, hint };
  }
  const failing = tests.findIndex((t) => !t.pass);
  if (failing < 0) {
    return { status: 'pass', tests, passed, diff: null, error: null, title: 'Todos os testes passaram', explanation: 'A saída confere nos três casos, inclusive nos testes ocultos.', reviewLine: null, hint };
  }
  const t = tests[failing];
  const exp = normalize(t.expected).split('\n'), act = normalize(t.actual).split('\n');
  let line = 0;
  while (line < Math.max(exp.length, act.length) && exp[line] === act[line]) line++;
  const e = exp[line] ?? '(nada)', a = act[line] ?? '(nada)';
  const iValue = /^\d+$/.test(exp[line] || '') ? Number(exp[line]) : line + 1;
  const orderLine = findOrderLine(code);
  let explanation = `Na linha ${line + 1} da saída, o esperado era "${e}" e seu programa imprimiu "${a}".`;
  if (e === 'FizzBuzz' && (a === 'Fizz' || a === 'Buzz')) {
    explanation = `Quando i vale ${iValue}, seu programa imprime "${a}", mas o esperado é "FizzBuzz". Como ${iValue} também é múltiplo de ${a === 'Fizz' ? 3 : 5}, a primeira condição verdadeira encerra o if/else e o teste de 15 nunca é alcançado.`;
  } else if (act.length !== exp.length && line >= Math.min(exp.length, act.length)) {
    explanation = `Seu programa imprimiu ${act.length} linha(s), mas eram esperadas ${exp.length}. Confira o limite do laço.`;
  }
  return { status: 'fail', tests, passed, diff: { testIndex: failing, line: line + 1, expected: e, actual: a, iValue }, error: null,
    title: `${passed} de ${tests.length} testes passaram`, explanation, reviewLine: orderLine, hint };
}

// ---------- estado ----------
type Action =
  | { type: 'moment'; moment: Moment; report?: Report | null }
  | { type: 'code'; code: string }
  | { type: 'running' }
  | { type: 'report'; report: Report }
  | { type: 'hint' }
  | { type: 'applyFix' }
  | { type: 'open' }
  | { type: 'focus'; line: number };

export const initialState: State = { screen: 'home', moment: 'home', code: SAVED_CODE, report: null, running: false, hintShown: false, solved: false, focusSignal: 0, focusLine: null };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'moment': {
      const m = a.moment;
      const base: State = { ...initialState, focusSignal: s.focusSignal };
      if (m === 'home') return base;
      if (m === 'resume') return { ...base, screen: 'lesson', moment: m };
      if (m === 'error') return { ...base, screen: 'lesson', moment: m, report: a.report ?? null };
      if (m === 'hint') return { ...base, screen: 'lesson', moment: m, report: a.report ?? null, hintShown: true };
      if (m === 'fixed') return { ...base, screen: 'lesson', moment: m, code: FIXED_CODE, report: a.report ?? null, hintShown: true };
      return { ...base, screen: 'lesson', moment: 'done', code: FIXED_CODE, report: a.report ?? null, hintShown: true, solved: true };
    }
    case 'open': return { ...s, screen: 'lesson', moment: s.moment === 'home' ? 'resume' : s.moment };
    case 'code': return { ...s, code: a.code, moment: s.moment === 'done' ? 'done' : s.moment };
    case 'running': return { ...s, running: true };
    case 'report': {
      const solved = s.solved || a.report.status === 'pass';
      return { ...s, running: false, report: a.report, solved, moment: solved ? 'done' : s.hintShown ? 'hint' : 'error' };
    }
    case 'hint': return { ...s, hintShown: true, moment: s.solved ? s.moment : 'hint' };
    case 'applyFix': return { ...s, code: FIXED_CODE, moment: s.solved ? s.moment : 'fixed' };
    case 'focus': return { ...s, focusSignal: s.focusSignal + 1, focusLine: a.line };
  }
}

export function useDemo() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const busy = useRef(false);
  const goTo = useCallback(async (m: Moment) => {
    let report: Report | null = null;
    if (m === 'error' || m === 'hint') report = await runTests(SAVED_CODE);
    if (m === 'done') report = await runTests(FIXED_CODE);
    dispatch({ type: 'moment', moment: m, report });
  }, []);
  const run = useCallback(async (code: string) => {
    if (busy.current) return;
    busy.current = true;
    dispatch({ type: 'running' });
    try { dispatch({ type: 'report', report: await runTests(code) }); } finally { busy.current = false; }
  }, []);
  const actions = useMemo(() => ({
    goTo,
    run,
    open: () => dispatch({ type: 'open' }),
    setCode: (code: string) => dispatch({ type: 'code', code }),
    hint: () => dispatch({ type: 'hint' }),
    applyFix: () => dispatch({ type: 'applyFix' }),
    focusLine: (line: number) => dispatch({ type: 'focus', line }),
  }), [goTo, run]);
  return { state, actions, progress: progressOf(state) };
}

export type Demo = ReturnType<typeof useDemo>;
