import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { isOfflineError, ApiError } from '../lib/api';
import { checkOffline } from '../lib/grading';
import { eventId, timezone } from '../lib/ids';
import { pick } from '../lib/loc';
import { enqueue, markSolvedLocally } from '../lib/offline';
import { refreshPending } from '../lib/sync';
import { ExerciseInput, ExercisePrompt, Feedback, isAnswered, useAnswer, type Result } from './ExerciseView';
import { Markdown } from './Markdown';
import { Zolack } from './Zolack';
import { Icon } from './Icon';
import { emitFx, motionReduced } from '../lib/fx';

export type SubmitPayload = { clientEventId: string; exerciseId: string; answer: any; hintsUsed: number; durationMs: number; occurredAt: string; timezone: string };

type Props = {
  ex: any;
  submit: (p: SubmitPayload) => Promise<Result>;
  /** Dados para enfileirar a tentativa offline (null = exige rede, ex.: diagnóstico). */
  offline?: { account: string; courseId: string; courseVersion: number; lessonId?: string; sessionId?: string } | null;
  onResult?: (r: Result, firstTry: boolean) => void;
  onNext: () => void;
  nextLabel?: string;
  /** Desafio/avaliação: uma resposta por questão, sem nova tentativa. */
  singleAttempt?: boolean;
};

/** Fluxo de um exercício: resposta, verificação (online ou offline), feedback, nova tentativa e avanço. */
export function ExerciseRunner({ ex: original, submit, offline, onResult, onNext, nextLabel, singleAttempt }: Props) {
  const { t, lang } = useI18n();
  const [alt, setAlt] = useState<any>(null);
  const ex = alt || original;
  const [answer, setAnswer] = useAnswer(ex);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hints, setHints] = useState(0);
  const attempts = useRef(0);
  const started = useRef(Date.now());
  const heading = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [wrongN, setWrongN] = useState(0);

  useEffect(() => { setAlt(null); setResult(null); setHints(0); attempts.current = 0; started.current = Date.now(); setError(''); heading.current?.focus(); }, [original?.id]);

  const check = async () => {
    if (!isAnswered(ex, answer) || busy) return;
    setBusy(true); setError('');
    const payload: SubmitPayload = { clientEventId: eventId(), exerciseId: ex.id, answer, hintsUsed: hints, durationMs: Date.now() - started.current, occurredAt: new Date().toISOString(), timezone: timezone() };
    let r: Result;
    try {
      r = await submit(payload);
    } catch (e) {
      if (isOfflineError(e) && offline && ex.type !== 'code') {
        const ok = await checkOffline(ex, answer);
        await enqueue(offline.account, { type: 'attempt', courseId: offline.courseId, courseVersion: offline.courseVersion, lessonId: offline.lessonId, sessionId: offline.sessionId, ...payload });
        if (ok && offline.lessonId) await markSolvedLocally(offline.account, offline.lessonId, ex.id);
        await refreshPending();
        r = { correct: !!ok, status: 'GRADED', offline: true };
        try { (navigator.serviceWorker as any)?.ready?.then((reg: any) => reg.sync?.register('codeck-sync')).catch(() => { /* Background Sync desativado: a fila sincroniza ao voltar a rede */ }); } catch { /* sem Background Sync */ }
      } else if (isOfflineError(e) && ex.type === 'code' && ex.alternative) {
        setAlt(ex.alternative); setBusy(false); return;
      } else {
        setError(e instanceof ApiError ? (t(`err.${e.code}` as any) !== `err.${e.code}` ? t(`err.${e.code}` as any) : e.message) : t('common.error'));
        setBusy(false); return;
      }
    }
    setBusy(false);
    if ((r.status === 'EXEC_UNAVAILABLE' || r.status === 'REJECTED') && r.alternative) { setAlt(r.alternative); return; }
    const first = attempts.current === 0;
    attempts.current++;
    setResult(r);
    emitFx(r.correct ? 'correct' : 'wrong');
    // Explicação, Zolack e botão (Tentar de novo ou Continuar) à vista juntos, acima da barra inferior.
    requestAnimationFrame(() => actionsRef.current?.scrollIntoView({ behavior: motionReduced() ? 'auto' : 'smooth', block: 'nearest' }));
    if (!r.correct) setWrongN((n) => n + 1);
    // Acerto na depuração: a linha escolhida acende (animação da interface).
    if (r.correct && ex.type === 'debug') requestAnimationFrame(() => inputRef.current?.querySelector('.ln-btn[aria-pressed="true"]')?.classList.add('is-zapped'));
    onResult?.(r, first);
  };
  const retry = () => {
    setResult(null);
    requestAnimationFrame(() => inputRef.current?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled]), textarea, select, .cm-content')?.focus());
  };
  const openHint = () => { setHints(1); emitFx('hint'); requestAnimationFrame(() => hintRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); };

  const done = result && (result.correct || singleAttempt);
  return (
    <section aria-labelledby={`ex-${ex.id}`}>
      {alt && <div className="alert warn" role="status">{t('lesson.execUnavailable')}</div>}
      <div id={`ex-${ex.id}`} ref={heading} tabIndex={-1}><ExercisePrompt ex={ex} /></div>
      <div className={`ex-input${result && !result.correct && !singleAttempt ? ' gaze' : ''}`} ref={inputRef} key={`in${wrongN}`}>
        {result && !result.correct && !singleAttempt && <p className="fix-tag"><Icon name="arrow" size={14} style={{ transform: 'rotate(90deg)' }} /> {t('lesson.fixHere')}</p>}
        <ExerciseInput ex={ex} value={answer} onChange={(v) => { setAnswer(v); if (result && !result.correct) setResult(null); }} disabled={busy || !!done} onSubmit={check} />
      </div>
      {ex.hint && !done && (
        hints > 0 ? (
          <div className="block-tip hint-open has-zolack" ref={hintRef}>
            {/* O Zolack fica ao lado do texto da dica, sem ocupar uma linha só para ele (no erro, ele passa para a explicação). */}
            {!result && <Zolack move="think" size="sm" decorative className="z-aside" />}
            <p className="row" style={{ gap: 6, margin: '0 0 4px', fontWeight: 900 }}><Icon name="hint" size={16} /> {t('lesson.hint')}</p><Markdown text={pick(ex.hint, lang)} />
          </div>
        )
          : <button type="button" className="btn ghost small hint-btn" onClick={openHint}><Icon name="hint" size={18} /> {t('lesson.hint')}</button>
      )}
      {error && <div className="alert error" role="alert">{error}</div>}
      {result && <Feedback ex={ex} result={result} aside={!result.correct && !singleAttempt ? <Zolack move="think" size="sm" decorative className="z-aside" /> : undefined} />}
      {result && !result.correct && !singleAttempt && (
        <div className="row" style={{ marginTop: 8 }}><button type="button" className="btn danger" onClick={retry}><Icon name="reset" size={18} /> {t('lesson.tryAgain')}</button></div>
      )}
      <div className="row ex-actions" ref={actionsRef} style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        {!done && <button type="button" className="btn" onClick={check} disabled={busy || !isAnswered(ex, answer)}>{busy ? t('common.loading') : ex.type === 'code' ? t('lesson.runTests') : t('lesson.check')}</button>}
        {done && <button type="button" className="btn gold" onClick={onNext} autoFocus>{nextLabel || t('lesson.next')}</button>}
      </div>
    </section>
  );
}
