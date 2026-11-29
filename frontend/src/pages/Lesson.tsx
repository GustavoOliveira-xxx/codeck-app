import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api, ApiError, isOfflineError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { eventId } from '../lib/ids';
import { pick, isFallback } from '../lib/loc';
import { cacheLesson, cachedLesson, solvedLocally } from '../lib/offline';
import { ContentBlocks } from '../components/ContentBlocks';
import { ExerciseRunner } from '../components/ExerciseRunner';
import type { Result } from '../components/ExerciseView';
import { Zolack } from '../components/Zolack';

type Phase = 'intro' | 'exercises' | 'review' | 'done';

export function LessonPage() {
  const { lessonId } = useParams();
  const { t, lang } = useI18n();
  const { me, loading } = useAuth();
  const nav = useNavigate();
  const [lesson, setLesson] = useState<any>(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('intro');
  const [idx, setIdx] = useState(0);
  const [missed, setMissed] = useState<any[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [lastLesson, setLastLesson] = useState<any>(null);
  const [xp, setXp] = useState(0);
  const [achievements, setAchievements] = useState<string[]>([]);
  const [offlineMode, setOfflineMode] = useState(false);
  const sessionId = useRef(eventId());
  const account = me?.authenticated ? me.id! : null;

  useEffect(() => {
    if (loading) return; // espera a sessão: com conta, a aula também vai para o cache offline
    setPhase('intro'); setIdx(0); setMissed([]); setReviewIdx(0); setLastLesson(null); setXp(0); setAchievements([]); sessionId.current = eventId();
    setLesson(null); setError('');
    api(`/api/lessons/${lessonId}`).then(async (l) => {
      // Grava no cache local antes de exibir: a aula fica disponível offline mesmo se o estudante sair logo.
      if (account) await cacheLesson(account, l).catch(() => {});
      setLesson(l); setOfflineMode(false);
    }).catch(async (e) => {
      if (isOfflineError(e) && account) {
        const cached = await cachedLesson(account, lessonId!);
        if (cached) {
          const solved = await solvedLocally(account, lessonId!);
          setLesson({ ...cached, solvedExercises: [...(cached.solvedExercises || []), ...solved] }); setOfflineMode(true); return;
        }
      }
      if (e instanceof ApiError && e.status === 401) { nav(`/entrar?voltar=/aulas/${lessonId}`, { replace: true }); return; }
      setError(e instanceof ApiError && e.code === 'lesson_locked' ? t('err.lesson_locked') : isOfflineError(e) ? t('err.network') : t('common.error'));
    });
  }, [lessonId, account, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const scored = lesson && (lesson.kind === 'challenge' || lesson.kind === 'final');
  const queue = useMemo(() => {
    if (!lesson) return [];
    if (scored) return lesson.exercises;
    const solved = new Set(lesson.solvedExercises || []);
    const pending = lesson.exercises.filter((e: any) => !solved.has(e.id) && !(e.alternative && solved.has(e.alternative.id)));
    return pending.length ? pending : lesson.exercises;
  }, [lesson, scored]);

  if (error) return <div className="card"><div className="alert error" role="alert">{error}</div><Link to="/catalogo">{t('learn.catalog')}</Link></div>;
  if (!lesson) return <p className="muted" role="status">{t('common.loading')}</p>;

  const submit = (p: any): Promise<Result> => api(`/api/lessons/${lesson.id}/attempts`, { method: 'POST', body: { ...p, courseVersion: lesson.courseVersion, sessionId: sessionId.current } });
  const onResult = (r: Result, first: boolean, ex: any) => {
    if (r.lesson) setLastLesson(r.lesson);
    if (r.xpAwarded) setXp((x) => x + (r.xpAwarded || 0));
    if (r.newAchievements?.length) setAchievements((a) => [...a, ...r.newAchievements!]);
    if (first && !r.correct && ex.variants?.length && !scored) setMissed((m) => [...m, ex.variants[0]]);
  };
  const offlineCtx = account ? { account, courseId: lesson.courseId, courseVersion: lesson.courseVersion, lessonId: lesson.id, sessionId: sessionId.current } : null;
  const header = (
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <div>
        <div className="small muted"><Link to={`/cursos/${lesson.courseId}`}>{pick(lesson.courseTitle, lang)}</Link> · {t(`kind.${lesson.kind}` as any)}</div>
        <h1 style={{ margin: '4px 0' }}>{pick(lesson.title, lang)}</h1>
        {isFallback(lesson.title, lang) && <p className="small muted">{t('common.fallback')}</p>}
      </div>
      {offlineMode && <span className="badge gold">offline</span>}
    </div>
  );

  if (phase === 'intro') return (
    <article className="card">
      {header}
      <p><strong>{t('lesson.objective')}:</strong> {pick(lesson.objective, lang)} · <span className="muted">{t('common.minutes', { n: lesson.minutes })}</span></p>
      {scored && <div className="alert">{t('lesson.challengeIntro')}</div>}
      <ContentBlocks blocks={lesson.content || []} />
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setPhase('exercises')} autoFocus>{t('lesson.start')}</button></div>
    </article>
  );

  if (phase === 'exercises') {
    const ex = queue[idx];
    const last = idx === queue.length - 1;
    return (
      <article className="card">
        {header}
        <p className="small muted" aria-live="polite">{t('lesson.exercise', { n: idx + 1, total: queue.length })}</p>
        <div className="progress" aria-hidden="true" style={{ marginBottom: 16 }}><span style={{ width: `${(idx / queue.length) * 100}%` }} /></div>
        <ExerciseRunner key={ex.id} ex={ex} submit={submit} offline={offlineCtx} singleAttempt={scored}
          onResult={(r, first) => onResult(r, first, ex)}
          onNext={() => { if (!last) setIdx(idx + 1); else setPhase(missed.length ? 'review' : 'done'); }} />
      </article>
    );
  }

  if (phase === 'review') {
    const ex = missed[reviewIdx];
    return (
      <article className="card">
        {header}
        <h2>{t('lesson.review')}</h2>
        <p className="small muted">{t('lesson.reviewIntro')}</p>
        <ExerciseRunner key={ex.id} ex={ex} submit={submit} offline={offlineCtx} onResult={(r, f) => onResult(r, f, ex)}
          onNext={() => (reviewIdx < missed.length - 1 ? setReviewIdx(reviewIdx + 1) : setPhase('done'))} />
      </article>
    );
  }

  const passed = scored ? lastLesson?.passed : true;
  const completed = lastLesson?.completed || offlineMode;
  return (
    <article className="card celebrate" aria-live="polite">
      <Zolack move={passed === false ? 'heart' : 'celebrate'} size={170} />
      <h1>{passed === false ? t('lesson.failed', { min: Math.round((lesson.passScore || 0.7) * 100) }) : completed ? t('lesson.done') : t('lesson.done')}</h1>
      {lastLesson?.score != null && <p className="kpi">{t('lesson.score', { score: Math.round(lastLesson.score * 100) })} {passed && '· ' + t('lesson.passed')}</p>}
      {offlineMode && <p className="small">{t('lesson.offlineGraded')}</p>}
      {xp > 0 && <p className="kpi" style={{ color: 'var(--gold-600)' }}>{t('lesson.xp', { n: xp })}</p>}
      {achievements.map((a) => <p key={a} className="badge gold">🏅 {t('lesson.newAchievement', { name: t(`ach.${a}` as any) })}</p>)}
      <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
        {passed === false && <button className="btn" onClick={() => { sessionId.current = eventId(); setIdx(0); setPhase('exercises'); }}>{t('lesson.tryAgain')}</button>}
        {lesson.nextLessonId && passed !== false && <Link className="btn gold" to={`/aulas/${lesson.nextLessonId}`}>{t('lesson.nextLesson')}</Link>}
        <Link className="btn ghost" to={`/cursos/${lesson.courseId}`}>{t('lesson.backCourse')}</Link>
        {me?.authenticated && <Link className="btn ghost" to="/praticar">{t('nav.practice')}</Link>}
      </div>
      {!me?.authenticated && <p style={{ marginTop: 16 }}><Link className="btn" to="/cadastro">{t('landing.cta')}</Link></p>}
    </article>
  );
}
