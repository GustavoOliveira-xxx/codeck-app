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
import { Icon } from '../components/Icon';
import { RollingNumber, Sparks, StreakIcon, type ApiStreak } from '../components/StreakUI';
import { isMilestone, ZolackModal } from '../components/ZolackFx';
import { emitFx } from '../lib/fx';
import { CountUp, RetroProgress } from '../components/Progress';

type Phase = 'intro' | 'exercises' | 'done';
type Item = { ex: any; fix: boolean };

function summaryText(text: string) {
  const plain = (text || '').replace(/```[\s\S]*?```/g, ' ').replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
  return plain.length > 90 ? plain.slice(0, 87) + '...' : plain;
}

export function LessonPage() {
  const { lessonId } = useParams();
  const { t, lang } = useI18n();
  const { me, loading } = useAuth();
  const nav = useNavigate();
  const [lesson, setLesson] = useState<any>(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('intro');
  const [idx, setIdx] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [lastLesson, setLastLesson] = useState<any>(null);
  const [xp, setXp] = useState(0);
  const [achievements, setAchievements] = useState<string[]>([]);
  const [offlineMode, setOfflineMode] = useState(false);
  const sessionId = useRef(eventId());
  const account = me?.authenticated ? me.id! : null;
  const [before, setBefore] = useState<{ streak: ApiStreak; courses: any[] } | null>(null);
  const [after, setAfter] = useState<{ streak: ApiStreak; courses: any[] } | null>(null);
  const [step, setStep] = useState(0);
  const [milestone, setMilestone] = useState<number | null>(null);
  const focused = phase === 'exercises';

  useEffect(() => {
    const html = document.documentElement;
    if (focused) html.dataset.focus = 'lesson'; else delete html.dataset.focus;
    return () => { delete html.dataset.focus; };
  }, [focused]);

  useEffect(() => { if (account) api('/api/me/dashboard').then((d) => setBefore({ streak: d.streak, courses: d.courses })).catch(() => {}); }, [account, lessonId]);
  useEffect(() => {
    if (phase !== 'done') return;
    emitFx('celebrate');
    setStep(0);
    const ts = [setTimeout(() => setStep(1), 300), setTimeout(() => setStep(2), 900), setTimeout(() => setStep(3), 1500)];
    if (account) api('/api/me/dashboard').then((d) => setAfter({ streak: d.streak, courses: d.courses })).catch(() => {});
    return () => ts.forEach(clearTimeout);
  }, [phase]);
  useEffect(() => {
    if (step < 3 || !after || !before || !account) return;
    const n = after.streak.current;
    if (n > before.streak.current && isMilestone(n)) {
      const key = `codeck:milestone:${account}:${n}`;
      try { if (!localStorage.getItem(key)) { localStorage.setItem(key, '1'); setMilestone(n); } } catch { setMilestone(n); }
    }
    if (n > before.streak.current) emitFx('streak');
  }, [step, after]);

  useEffect(() => {
    if (loading) return;
    setPhase('intro'); setIdx(0); setItems([]); setCorrectCount(0); setLastLesson(null); setXp(0); setAchievements([]); sessionId.current = eventId();
    setLesson(null); setError('');
    api(`/api/lessons/${lessonId}`).then(async (l) => {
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
  }, [lessonId, account, loading]);

  const scored = lesson && (lesson.kind === 'challenge' || lesson.kind === 'final');
  const plan = useMemo(() => {
    if (!lesson) return { fresh: [] as Item[], fixes: [] as Item[] };
    if (scored) return { fresh: lesson.exercises.map((ex: any) => ({ ex, fix: false })), fixes: [] };
    const solved = new Set<string>(lesson.solvedExercises || []);
    const seen = new Set<string>([...(lesson.seenExercises || []), ...solved]);
    const has = (set: Set<string>, e: any) => set.has(e.id) || (e.alternative && set.has(e.alternative.id));
    const open = lesson.exercises.filter((e: any) => !has(solved, e));
    return {
      fresh: open.filter((e: any) => !has(seen, e)).map((ex: any) => ({ ex, fix: false })),
      fixes: open.filter((e: any) => has(seen, e)).map((ex: any) => ({ ex, fix: true })),
    };
  }, [lesson, scored]);
  const startExercises = () => {
    const list = [...plan.fresh, ...plan.fixes];
    sessionId.current = eventId();
    setItems(list); setIdx(0); setCorrectCount(0);
    setPhase(list.length ? 'exercises' : 'done');
  };

  if (error) return <div className="card"><div className="alert error" role="alert">{error}</div><Link to="/catalogo">{t('learn.catalog')}</Link></div>;
  if (!lesson) return <p className="muted" role="status">{t('common.loading')}</p>;

  const submit = (p: any): Promise<Result> => api(`/api/lessons/${lesson.id}/attempts`, { method: 'POST', body: { ...p, courseVersion: lesson.courseVersion, sessionId: sessionId.current } });
  const onResult = (r: Result, item: Item) => {
    if (r.lesson) setLastLesson(r.lesson);
    if (r.xpAwarded) setXp((x) => x + (r.xpAwarded || 0));
    if (r.newAchievements?.length) setAchievements((a) => [...a, ...r.newAchievements!]);
    if (r.correct) setCorrectCount((n) => n + 1);
    else if (!scored) setItems((list) => [...list, { ex: item.ex, fix: true }]);
  };
  const offlineCtx = account ? { account, courseId: lesson.courseId, courseVersion: lesson.courseVersion, lessonId: lesson.id, sessionId: sessionId.current } : null;
  const header = (
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <div>
        <p className="kicker"><Link to={`/cursos/${lesson.courseId}`}>{pick(lesson.courseTitle, lang)}</Link> · {t(`kind.${lesson.kind}` as any)}</p>
        <h1 style={{ margin: '4px 0' }}>{pick(lesson.title, lang)}</h1>
        {isFallback(lesson.title, lang) && <p className="small muted">{t('common.fallback')}</p>}
      </div>
      {offlineMode && <span className="badge gold">offline</span>}
    </div>
  );

  const solvedCount = (lesson.solvedExercises || []).length;
  const finished = !!lesson.completed;
  const resumeAt = Math.min(solvedCount + 1, lesson.exercises.length);
  const go = (id: string) => { const el = document.getElementById(id); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.focus({ preventScroll: true }); };
  if (phase === 'intro') return (
    <article className="card manual">
      <div className="manual-grid">
        <aside className="manual-index" aria-label={t('lesson.contents')}>
          <p className="kicker">{t('lesson.contents')}</p>
          <ol>
            <li><a href="#m-read" onClick={(e) => { e.preventDefault(); go('m-read'); }}><span>1</span>{t('lesson.sectionRead')}</a></li>
            <li><a href="#m-ex" onClick={(e) => { e.preventDefault(); go('m-ex'); }}><span>2</span>{t('lesson.sectionExercises')}</a></li>
            {solvedCount > 0 && !scored && !finished && <li><a className="mark-link" href="#m-ex" onClick={(e) => { e.preventDefault(); go('m-ex'); }}><Icon name="bookmark" size={16} /> {t('lesson.readingMarkText', { n: resumeAt, total: lesson.exercises.length })}</a></li>}
          </ol>
          <div className="progress" aria-hidden="true"><span style={{ width: `${(solvedCount / Math.max(1, lesson.exercises.length)) * 100}%` }} /></div>
        </aside>
        <div className="manual-read">
          {header}
          <p className="dek">{pick(lesson.objective, lang)} · <span className="muted">{t('common.minutes', { n: lesson.minutes })}</span></p>
          {scored && <div className="alert">{t('lesson.challengeIntro')}</div>}
          <h2 className="manual-section" id="m-read" tabIndex={-1}><span>1</span>{t('lesson.sectionRead')}</h2>
          <ContentBlocks blocks={lesson.content || []} />
          <h2 className="manual-section" id="m-ex" tabIndex={-1}><span>2</span>{t('lesson.sectionExercises')}</h2>
          {solvedCount > 0 && !scored && !finished && <div className="reading-mark"><strong>{t('lesson.readingMark')}</strong> · {t('lesson.readingMarkText', { n: resumeAt, total: lesson.exercises.length })}</div>}
          {finished ? (
            <section className="lesson-summary" aria-labelledby="summary-title">
              <h3 id="summary-title"><Icon name="check" size={20} /> {t('lesson.summaryTitle')}</h3>
              <p className="small muted">{t('lesson.summaryText')}</p>
              <ol>
                {lesson.exercises.map((e: any, i: number) => (
                  <li key={e.id}><Icon name="check" size={16} /><span><strong>{t('lesson.summaryItem', { n: i + 1 })}</strong> {summaryText(pick(e.prompt, lang))}</span></li>
                ))}
              </ol>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                {lesson.nextLessonId && <Link className="btn gold" to={`/aulas/${lesson.nextLessonId}`}>{t('lesson.nextLesson')} <Icon name="arrow" size={18} /></Link>}
                <Link className="btn ghost" to={me?.authenticated ? '/praticar' : `/cursos/${lesson.courseId}`}>{me?.authenticated ? t('nav.practice') : t('lesson.backCourse')}</Link>
              </div>
            </section>
          ) : (
            <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn gold" onClick={startExercises}>{solvedCount > 0 && !scored ? t('learn.continueLesson') : t('lesson.start')} <Icon name="arrow" size={18} /></button></div>
          )}
        </div>
      </div>
    </article>
  );

  const focusTop = (done: number, total: number) => (
    <header className="focus-top">
      <Link className="focus-x" to={me?.authenticated ? '/aprender' : `/cursos/${lesson.courseId}`} aria-label={t('common.close')}><Icon name="cross" size={26} /></Link>
      <div className="focus-progress" role="progressbar" aria-label={pick(lesson.title, lang)} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span style={{ width: `${(done / Math.max(1, total)) * 100}%` }}><i /></span>
      </div>
      {offlineMode && <span className="badge gold">offline</span>}
    </header>
  );

  if (phase === 'exercises') {
    const item = items[idx];
    const goNext = () => { if (idx < items.length - 1) setIdx(idx + 1); else setPhase('done'); };
    return (
      <div className="focus-lesson">
        {focusTop(correctCount, plan.fresh.length + plan.fixes.length)}
        <article className="focus-card">
          <p className="focus-tag"><Link to={`/cursos/${lesson.courseId}`}>{pick(lesson.courseTitle, lang)}</Link> · {pick(lesson.title, lang)}</p>
          {item.fix ? <p className="mistake-tag"><Icon name="reset" size={16} /> {t('lesson.previousMistake')}</p>
            : <p className="focus-count" aria-live="polite">{t('lesson.exercise', { n: Math.min(idx + 1, plan.fresh.length + plan.fixes.length), total: plan.fresh.length + plan.fixes.length })}</p>}
          <ExerciseRunner key={`${item.ex.id}-${idx}`} ex={item.ex} submit={submit} offline={offlineCtx} singleAttempt
            onResult={(r) => onResult(r, item)} onNext={goNext} />
        </article>
      </div>
    );
  }

  const passed = scored ? lastLesson?.passed : true;
  const bs = before?.streak, as = after?.streak;
  const shownStreak = step >= 3 && as ? as.current : bs?.current ?? 0;
  const increased = !!(bs && as && as.current > bs.current);
  const course = after?.courses?.find((c: any) => c.id === lesson.courseId) || before?.courses?.find((c: any) => c.id === lesson.courseId);
  const days = (n: number) => (n === 1 ? t('stats.day', { n }) : t('stats.days', { n }));
  return (
    <article className="card celebrate" aria-live="polite" style={{ position: 'relative', overflow: 'hidden' }}>
      {passed !== false && step >= 1 && <div className="fx-rays" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg`, '--d': `${i * 35}ms` } as React.CSSProperties} />)}</div>}
      <div style={{ position: 'relative' }}>
        {passed !== false ? <div className="done-seal"><Icon name="check" size={46} /></div> : <Zolack move="heart" size="lg" />}
        <p className="kicker" style={{ color: 'var(--success)' }}>{passed === false ? '' : t('lesson.done')}</p>
        <h1>{passed === false ? t('lesson.failed', { min: Math.round((lesson.passScore || 0.7) * 100) }) : pick(lesson.title, lang)}</h1>
        {lastLesson?.score != null && <p className="kpi">{t('lesson.score', { score: Math.round(lastLesson.score * 100) })} {passed && '· ' + t('lesson.passed')}</p>}
        {offlineMode && <p className="small">{t('lesson.offlineGraded')}</p>}
        <div className="done-stats">
          {xp > 0 && step >= 2 && (
            <div className="done-stat xp">
              <Icon name="star" size={24} /><span><strong>+<CountUp to={xp} /> XP</strong><small>{t('lesson.xpToday')}</small></span>
            </div>
          )}
          {bs && (
            <div className={`done-stat streak${step >= 3 && increased ? ' is-on' : ''}`}>
              {step >= 3 && increased && <Sparks />}
              <StreakIcon state={step >= 3 && (as?.studiedToday) ? (milestone ? 'milestone' : 'active') : 'pending'} size={36} />
              <span><strong><RollingNumber value={shownStreak} /> {shownStreak === 1 ? t('stats.day', { n: 1 }).replace(/^1 /, '') : t('stats.days', { n: 0 }).replace(/^0 /, '')}</strong>
                <small>{step < 3 || !as ? t('stats.streak') : increased ? t('streak.dayKept', { n: days(as.current) }) : t('streak.alreadyKept', { n: days(as.current) })}</small></span>
            </div>
          )}
        </div>
        {course && step >= 2 && (
          <div className="done-progress">
            <small>{t('lesson.moduleProgress', { done: course.completed, total: course.total })}</small>
            <RetroProgress value={course.completed} total={course.total} label={pick(course.title, lang)} />
          </div>
        )}
        {passed !== false && <Zolack move="celebrate" size="lg" decorative reserve={step < 1} className="done-zolack" />}
        {achievements.map((a) => <p key={a} className="badge gold"><Icon name="medal" size={16} /> {t('lesson.newAchievement', { name: t(`ach.${a}` as any) })}</p>)}
        <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
          {passed === false && <button className="btn" onClick={startExercises}>{t('lesson.tryAgain')}</button>}
          {lesson.nextLessonId && passed !== false && <Link className="btn gold" to={`/aulas/${lesson.nextLessonId}`}>{t('lesson.nextLesson')} <Icon name="arrow" size={18} /></Link>}
          <Link className="btn ghost" to={`/cursos/${lesson.courseId}`}>{t('lesson.backCourse')}</Link>
          {me?.authenticated && <Link className="btn ghost" to="/praticar">{t('nav.practice')}</Link>}
        </div>
        {!me?.authenticated && <p style={{ marginTop: 16 }}><Link className="btn" to="/cadastro">{t('landing.cta')}</Link></p>}
      </div>
      {milestone && <ZolackModal kind="marco" value={milestone} onClose={() => setMilestone(null)} />}
    </article>
  );
}
