import { lazy, Suspense, useEffect, useId, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { pick } from '../lib/loc';
import { CodeBlock } from './CodeBlock';
import { Flowchart } from './Flowchart';
import { inline, Markdown } from './Markdown';
import { Icon } from './Icon';

// Editor carregado sob demanda: só exercícios de código baixam o CodeMirror.
const CodeEditor = lazy(() => import('./CodeEditor').then((m) => ({ default: m.CodeEditor })));

export type Result = {
  correct: boolean; status: string; feedback?: any; explanation?: any; solution?: any; tests?: any[]; stderr?: string;
  alternative?: any; offline?: boolean; lesson?: any; xpAwarded?: number; newAchievements?: string[];
};

export function emptyAnswer(ex: any): any {
  switch (ex.type) {
    case 'fill_blank': return (ex.blanks || []).map(() => '');
    case 'order': return (ex.items || []).map((i: any) => i.id);
    case 'match': case 'flowchart': return {};
    case 'debug': return { line: 0, option: '' };
    case 'code': return ex.starter || '';
    case 'true_false': return null;
    default: return '';
  }
}

export function isAnswered(ex: any, a: any): boolean {
  switch (ex.type) {
    case 'multiple_choice': return !!a;
    case 'true_false': return a === true || a === false;
    case 'fill_blank': return Array.isArray(a) && a.every((x: string) => x.trim() !== '');
    case 'order': return true;
    case 'match': return Object.keys(a || {}).length === (ex.left || []).length;
    case 'flowchart': return Object.keys(a || {}).length === (ex.nodes || []).filter((n: any) => n.slot).length;
    case 'debug': return a?.line > 0 && !!a?.option;
    case 'output': return String(a ?? '').length > 0;
    case 'code': return String(a ?? '').trim().length > 0;
    default: return false;
  }
}

/** Entrada da resposta para cada formato de exercício. Tudo operável por teclado e com rótulos para leitor de tela. */
export function ExerciseInput({ ex, value, onChange, disabled, onSubmit }: { ex: any; value: any; onChange: (v: any) => void; disabled?: boolean; onSubmit?: () => void }) {
  const { lang, t } = useI18n();
  const gid = useId();
  const txt = (x: any) => pick(x, lang);
  const isCode = (x: any) => typeof x === 'string';
  const optionLabel = (o: any) => (isCode(o.text) && /[;{}()=<>]|^\s*[a-z_]+\s*$/i.test(o.text) ? <code>{o.text}</code> : /`[^`]+`/.test(txt(o.text)) ? inline(txt(o.text), o.id) : txt(o.text));

  switch (ex.type) {
    case 'multiple_choice':
      return (
        <fieldset className="ex-options" disabled={disabled} style={{ border: 0, padding: 0 }}>
          <legend className="sr-only">{txt(ex.prompt)}</legend>
          {ex.options.map((o: any) => (
            <label key={o.id} className="opt">
              <input type="radio" name={gid} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
              <span>{optionLabel(o)}</span>
            </label>
          ))}
        </fieldset>
      );
    case 'true_false':
      return (
        <fieldset className="ex-options" disabled={disabled} style={{ border: 0, padding: 0 }}>
          <legend className="sr-only">{txt(ex.prompt)}</legend>
          {[true, false].map((v) => (
            <label key={String(v)} className="opt">
              <input type="radio" name={gid} checked={value === v} onChange={() => onChange(v)} />
              <span>{v ? t('ex.true') : t('ex.false')}</span>
            </label>
          ))}
        </fieldset>
      );
    case 'fill_blank':
      return (
        <div className="stack" style={{ margin: '12px 0' }}>
          {(ex.blanks || []).map((_: any, i: number) => (
            <div className="field" key={i}>
              <label htmlFor={`${gid}-${i}`}>{t('ex.blank', { n: i + 1 })}</label>
              <input id={`${gid}-${i}`} type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={disabled}
                value={value[i] ?? ''} onChange={(e) => { const nv = [...value]; nv[i] = e.target.value; onChange(nv); }}
                onKeyDown={(e) => { if (e.key === 'Enter') onSubmit?.(); }} style={{ fontFamily: 'ui-monospace, monospace' }} />
            </div>
          ))}
        </div>
      );
    case 'order': {
      const items = Object.fromEntries((ex.items || []).map((i: any) => [i.id, i]));
      const move = (idx: number, d: number) => {
        const nv = [...value];
        const j = idx + d;
        if (j < 0 || j >= nv.length) return;
        [nv[idx], nv[j]] = [nv[j], nv[idx]];
        onChange(nv);
      };
      return (
        <div>
          <p className="small muted">{t('ex.orderHelp')}</p>
          <ol className="order-list" aria-live="polite">
            {value.map((id: string, idx: number) => (
              <li key={id}>
                <span className="badge" aria-hidden="true">{idx + 1}</span>
                {isCode(items[id]?.text) ? <pre>{items[id]?.text}</pre> : <span style={{ flex: 1 }}>{txt(items[id]?.text)}</span>}
                <button type="button" className="icon-btn" disabled={disabled || idx === 0} onClick={() => move(idx, -1)} aria-label={`${t('ex.moveUp')}: ${idx + 1}`}>↑</button>
                <button type="button" className="icon-btn" disabled={disabled || idx === value.length - 1} onClick={() => move(idx, 1)} aria-label={`${t('ex.moveDown')}: ${idx + 1}`}>↓</button>
              </li>
            ))}
          </ol>
        </div>
      );
    }
    case 'match':
      return (
        <div className="stack" style={{ margin: '12px 0' }}>
          <p className="small muted">{t('ex.matchHelp')}</p>
          {(ex.left || []).map((l: any) => (
            <div key={l.id} className="field">
              <label htmlFor={`${gid}-${l.id}`}>{isCode(l.text) ? <code>{l.text}</code> : txt(l.text)}</label>
              <select id={`${gid}-${l.id}`} disabled={disabled} value={value[l.id] || ''} onChange={(e) => onChange({ ...value, [l.id]: e.target.value })}>
                <option value="">{t('ex.choose')}</option>
                {(ex.right || []).map((r: any) => <option key={r.id} value={r.id}>{txt(r.text)}</option>)}
              </select>
            </div>
          ))}
        </div>
      );
    case 'flowchart': {
      const opt = (id: string) => ex.options.find((o: any) => o.id === value[id]);
      return (
        <div>
          <Flowchart nodes={ex.nodes} edges={ex.edges || []} slotText={(id) => (opt(id) ? txt(opt(id).text) : undefined)} />
          {(ex.nodes || []).filter((n: any) => n.slot).map((n: any, i: number) => (
            <div key={n.id} className="field">
              <label htmlFor={`${gid}-${n.id}`}>{t('ex.slot')} {i + 1}</label>
              <select id={`${gid}-${n.id}`} disabled={disabled} value={value[n.id] || ''} onChange={(e) => onChange({ ...value, [n.id]: e.target.value })}>
                <option value="">{t('ex.choose')}</option>
                {ex.options.map((o: any) => <option key={o.id} value={o.id}>{txt(o.text)}</option>)}
              </select>
            </div>
          ))}
        </div>
      );
    }
    case 'output':
      return (
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor={gid}>{t('ex.yourOutput')}</label>
          <textarea id={gid} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} rows={3} spellCheck={false} autoCapitalize="off" style={{ minHeight: 80 }} />
        </div>
      );
    case 'debug': {
      const lines = String(ex.code || '').split('\n');
      return (
        <div>
          <fieldset style={{ border: 0, padding: 0, margin: '12px 0' }} disabled={disabled}>
            <legend style={{ fontWeight: 700 }}>{t('ex.selectLine')}</legend>
            <div className="codeblock debug-lines" style={{ padding: 8 }}>
              {lines.map((l, i) => (
                <button type="button" key={i} className="ln-btn" aria-pressed={value.line === i + 1} onClick={() => onChange({ ...value, line: i + 1 })}
                  aria-label={`${t('ex.line', { n: i + 1 })}: ${l}`}>
                  <span className="ln-no" aria-hidden="true">{i + 1}</span><span style={{ whiteSpace: 'pre' }}>{l || ' '}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="ex-options" disabled={disabled} style={{ border: 0, padding: 0 }}>
            <legend style={{ fontWeight: 700 }}>{t('ex.chooseFix')}</legend>
            {ex.options.map((o: any) => (
              <label key={o.id} className="opt">
                <input type="radio" name={gid} checked={value.option === o.id} onChange={() => onChange({ ...value, option: o.id })} />
                <span>{optionLabel(o)}</span>
              </label>
            ))}
          </fieldset>
        </div>
      );
    }
    case 'code':
      return (
        <div style={{ marginTop: 12 }}>
          {(ex.examples || []).map((tc: any, i: number) => (
            <div key={i} className="small" style={{ marginBottom: 8 }}>
              <strong>{t('lesson.example')}:</strong> {tc.stdin ? <>{t('lesson.stdin')} <code>{tc.stdin}</code> · </> : null}
              {t('lesson.expected')} <code style={{ whiteSpace: 'pre-wrap' }}>{tc.expected}</code>
              {ex.hiddenTests > 0 && <span className="muted"> · {t('lesson.hiddenTests', { n: ex.hiddenTests })}</span>}
            </div>
          ))}
          <Suspense fallback={<textarea aria-label={txt(ex.prompt)} value={value} onChange={(e) => onChange(e.target.value)} />}><CodeEditor value={value} onChange={onChange} language={ex.language} label={txt(ex.prompt)} onSubmit={onSubmit} /></Suspense>
        </div>
      );
    default:
      return <p className="alert">Formato não suportado: {ex.type}</p>;
  }
}

export function ExercisePrompt({ ex }: { ex: any }) {
  const { lang } = useI18n();
  return (
    <div>
      <div style={{ fontSize: '1.08rem', fontWeight: 600 }}><Markdown text={pick(ex.prompt, lang)} /></div>
      {ex.code && ex.type !== 'debug' && <CodeBlock code={ex.code} language={ex.language} />}
    </div>
  );
}

export function Feedback({ ex, result, aside }: { ex: any; result: Result; aside?: ReactNode }) {
  const { lang, t } = useI18n();
  const ok = result.correct;
  const solution = result.solution;
  const showSolution = solution !== undefined && solution !== null && !ok;
  const solText = () => {
    if (ex.type === 'multiple_choice') return pick(ex.options.find((o: any) => o.id === solution)?.text, lang);
    if (ex.type === 'true_false') return solution ? t('ex.true') : t('ex.false');
    if (ex.type === 'fill_blank') return (solution as string[]).join(' · ');
    if (ex.type === 'debug') return `${t('ex.line', { n: solution.line })} · ${pick(ex.options.find((o: any) => o.id === solution.option)?.text, lang)}`;
    if (ex.type === 'order') { const m = Object.fromEntries(ex.items.map((i: any) => [i.id, pick(i.text, lang)])); return (solution as string[]).map((id) => m[id]).join('\n'); }
    if (ex.type === 'match') { const r = Object.fromEntries(ex.right.map((i: any) => [i.id, pick(i.text, lang)])); return ex.left.map((l: any) => `${pick(l.text, lang)} → ${r[solution[l.id]]}`).join('\n'); }
    if (ex.type === 'flowchart') { const o = Object.fromEntries(ex.options.map((i: any) => [i.id, pick(i.text, lang)])); return Object.values(solution).map((v: any) => o[v]).join(' · '); }
    return String(solution);
  };
  return (
    <div className={`feedback ${ok ? 'ok' : 'bad'}`} role="status" aria-live="polite">
      {ok && <span className="fx-stamp" aria-hidden="true">{t('lesson.stamp')}</span>}
      {aside}
      <h3><span className="fb-icon"><Icon name={ok ? 'check' : 'cross'} size={22} /></span>{ok ? t('lesson.correct') : (result.status && result.status !== 'GRADED' ? t(`lesson.status.${result.status}` as any) : t('lesson.incorrect'))}</h3>
      {result.offline && <p className="small">{t('lesson.offlineGraded')}</p>}
      {result.feedback && <Markdown text={pick(result.feedback, lang)} />}
      {result.stderr && <pre className="output" style={{ minHeight: 0 }}>{result.stderr}</pre>}
      {result.tests?.filter((x: any) => !x.passed && !x.hidden).map((x: any) => (
        <div key={x.index} className="small">
          {x.stdin ? <div>{t('lesson.stdin')}: <code>{x.stdin}</code></div> : null}
          <div>{t('lesson.expected')}: <code style={{ whiteSpace: 'pre-wrap' }}>{x.expected}</code></div>
          <div>{t('lesson.got')}: <code style={{ whiteSpace: 'pre-wrap' }}>{x.actual}</code></div>
        </div>
      ))}
      {showSolution && <div><strong>{t('lesson.solution')}:</strong> <pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{solText()}</pre></div>}
      {result.explanation && <div><strong>{t('lesson.why')}:</strong> <Markdown text={pick(result.explanation, lang)} /></div>}
    </div>
  );
}

/** Mantém o estado da resposta reiniciado quando o exercício muda. */
export function useAnswer(ex: any) {
  const [value, setValue] = useState<any>(() => emptyAnswer(ex));
  useEffect(() => setValue(emptyAnswer(ex)), [ex?.id]);
  return [value, setValue] as const;
}
