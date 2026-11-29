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
        try { (navigator.serviceWorker as any)?.ready?.then((reg: any) => reg.sync?.register('codeck-sync')); } catch { /* sem Background Sync */ }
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
    onResult?.(r, first);
  };

  const done = result && (result.correct || singleAttempt);
  return (
    <section aria-labelledby={`ex-${ex.id}`}>
      {alt && <div className="alert warn" role="status">{t('lesson.execUnavailable')}</div>}
      <div id={`ex-${ex.id}`} ref={heading} tabIndex={-1}><ExercisePrompt ex={ex} /></div>
      <ExerciseInput ex={ex} value={answer} onChange={(v) => { setAnswer(v); if (result && !result.correct) setResult(null); }} disabled={busy || !!done} onSubmit={check} />
      {ex.hint && !done && (
        hints > 0 ? <div className="block-tip"><Markdown text={pick(ex.hint, lang)} /></div>
          : <button type="button" className="btn ghost small" onClick={() => setHints(1)}>💡 {t('lesson.hint')}</button>
      )}
      {error && <div className="alert error" role="alert">{error}</div>}
      {result && <Feedback ex={ex} result={result} />}
      {result && !result.correct && !singleAttempt && (
        <div className="row" style={{ marginTop: 8 }}><Zolack move="think" size={72} decorative /><span className="small muted">{t('lesson.tryAgain')}…</span></div>
      )}
      <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        {!done && <button type="button" className="btn" onClick={check} disabled={busy || !isAnswered(ex, answer)}>{busy ? t('common.loading') : ex.type === 'code' ? t('lesson.runTests') : t('lesson.check')}</button>}
        {done && <button type="button" className="btn gold" onClick={onNext} autoFocus>{nextLabel || t('lesson.next')}</button>}
      </div>
    </section>
  );
}
