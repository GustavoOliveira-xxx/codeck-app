// Runtimes controlados no navegador para o Laboratório: JavaScript em Web Worker descartável (com tempo limite)
// e SQL com sql.js (SQLite em WebAssembly). HTML/CSS usam iframe com sandbox sem scripts de mesma origem.
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

export type RunResult = { status: string; stdout: string; stderr: string; durationMs: number };

const WORKER_SRC = `
self.onmessage = (e) => {
  const out = [];
  const fmt = (a) => a.map((x) => typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })()).join(' ');
  const push = (s) => { out.push(s); if (out.join('\\n').length > 65536) throw new Error('OUTPUT_LIMIT'); };
  self.console = { log: (...a) => push(fmt(a)), error: (...a) => push(fmt(a)), warn: (...a) => push(fmt(a)), info: (...a) => push(fmt(a)) };
  const lines = String(e.data.stdin || '').split('\\n');
  let li = 0;
  self.prompt = () => (li < lines.length ? lines[li++] : null);
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    new AsyncFunction('input', e.data.code)(e.data.stdin || '').then(
      () => self.postMessage({ ok: true, out: out.join('\\n') }),
      (err) => self.postMessage({ ok: false, out: out.join('\\n'), err: String(err && err.stack || err) }));
  } catch (err) { self.postMessage({ ok: false, out: out.join('\\n'), err: String(err && err.message || err) }); }
};`;

export function runJavaScript(code: string, stdin: string, timeoutMs = 3000): Promise<RunResult> {
  return new Promise((resolve) => {
    const start = performance.now();
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const w = new Worker(url);
    const timer = setTimeout(() => { w.terminate(); URL.revokeObjectURL(url); resolve({ status: 'TIMEOUT', stdout: '', stderr: `Tempo limite de ${timeoutMs / 1000}s`, durationMs: timeoutMs }); }, timeoutMs);
    w.onmessage = (e) => {
      clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url);
      const d = e.data;
      resolve({ status: d.ok ? 'OK' : (String(d.err).includes('OUTPUT_LIMIT') ? 'OUTPUT_LIMIT' : 'RUNTIME_ERROR'), stdout: d.out ? d.out + '\n' : '', stderr: d.err || '', durationMs: Math.round(performance.now() - start) });
    };
    w.postMessage({ code, stdin });
  });
}

let sqlPromise: Promise<any> | null = null;
export async function runSql(setup: string, query: string): Promise<RunResult> {
  const start = performance.now();
  sqlPromise ??= initSqlJs({ locateFile: () => wasmUrl });
  const SQL = await sqlPromise;
  const db = new SQL.Database();
  try {
    if (setup.trim()) db.run(setup);
    const res = db.exec(query);
    const out = res.map((r: any) => [r.columns.join('|'), ...r.values.map((v: any[]) => v.map((x) => (x === null ? 'NULL' : String(x))).join('|'))].join('\n')).join('\n\n');
    return { status: 'OK', stdout: out + (out ? '\n' : ''), stderr: '', durationMs: Math.round(performance.now() - start) };
  } catch (e: any) {
    return { status: 'RUNTIME_ERROR', stdout: '', stderr: String(e?.message || e), durationMs: Math.round(performance.now() - start) };
  } finally {
    db.close();
  }
}
