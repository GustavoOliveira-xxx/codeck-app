import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { pick } from '../lib/loc';
import { cacheLesson, cachePractice, cachedLessons } from '../lib/offline';
import { Zolack } from '../components/Zolack';
import { Icon } from '../components/Icon';
import { RollingNumber, StreakIcon, StreakPanel, streakState, FreezeIcon, type ApiStreak } from '../components/StreakUI';
import { ZolackModal } from '../components/ZolackFx';
import { RetroProgress } from '../components/Progress';

export function Stats({ xp, streak }: { xp: number; streak: any }) {
  const { t } = useI18n();
  const days = (n: number) => (n === 1 ? t('stats.day', { n }) : t('stats.days', { n }));
  return (
    <div className="stats-row">
      <div className="stat"><Icon name="star" size={22} /><span><small>{t('stats.xp')}</small><strong>{xp}</strong></span></div>
      <div className="stat"><StreakIcon state={streakState(streak)} size={22} /><span><small>{t('stats.streak')}</small><strong>{days(streak?.current ?? 0)}</strong></span></div>
      <div className="stat"><Icon name="trophy" size={22} /><span><small>{t('stats.best')}</small><strong>{days(streak?.best ?? 0)}</strong></span></div>
      <div className="stat"><FreezeIcon size={22} /><span><small>{t('stats.freezes')}</small><strong>{streak?.freezes ?? 0}</strong></span></div>
    </div>
  );
}

function useFreezeNotice(streak?: ApiStreak, account?: string) {
  const [show, setShow] = useState(false);
  const yesterday = streak ? new Date(Date.parse(`${streak.today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) : '';
  const covered = !!streak && (streak.protectedDays || []).includes(yesterday);
  const key = `codeck:shield:${account}:${yesterday}`;
  useEffect(() => {
    if (!covered) return;
    try { if (!localStorage.getItem(key)) setShow(true); } catch { setShow(true); }
  }, [covered, key]);
  const close = () => { setShow(false); try { localStorage.setItem(key, '1'); } catch {  } };
  return { covered, show, close };
}

const OFFSETS = [0, 56, 30, -36, -64, -30];
const NODE_ICONS = ['code', 'brief', 'eye', 'list', 'compass'] as const;

function trailNodes(module: any) {
  const lessons = module.units.flatMap((u: any) => u.lessons);
  return module.challenge ? [...lessons, module.challenge] : lessons;
}

function useUnit(rec: any) {
  const [unit, setUnit] = useState<{ course: any; module: any; index: number } | null>(null);
  const courseId = rec?.type === 'lesson' ? rec.courseId : null;
  const lessonId = rec?.type === 'lesson' ? rec.lessonId : null;
  useEffect(() => {
    if (!courseId) { setUnit(null); return; }
    let live = true;
    api(`/api/courses/${courseId}`).then((c) => {
      const index = c.structure.findIndex((m: any) => trailNodes(m).some((l: any) => l.id === lessonId));
      if (live) setUnit(index >= 0 ? { course: c, module: c.structure[index], index } : null);
    }).catch(() => { if (live) setUnit(null); });
    return () => { live = false; };
  }, [courseId, lessonId]);
  return unit;
}

export function Learn() {
  const { t, lang } = useI18n();
  const { me, offlineAccount } = useAuth();
  const [d, setD] = useState<any>(null);
  const [offlineLessons, setOfflineLessons] = useState<any[]>([]);
  const [panel, setPanel] = useState(false);
  useEffect(() => {
    api('/api/me/dashboard').then(setD).catch(() => setD({ offline: true }));
    if (me?.id) {
      api('/api/offline/bundle').then(async (b) => {
        for (const l of b.lessons) await cacheLesson(me.id!, l);
        if (b.review) await cachePractice(me.id!, b.review);
      }).catch(() => {});
      cachedLessons(me.id).then(setOfflineLessons).catch(() => {});
    }
  }, [me?.id]);
  const freeze = useFreezeNotice(d?.streak, me?.id);
  const unit = useUnit(d?.recommendation);
  if (!d) return <p className="muted" role="status">{t('common.loading')}</p>;
  if (d.offline || offlineAccount) return (
    <div className="stack">
      <h1>{t('learn.hello', { name: me?.displayName || '' })}</h1>
      <div className="alert warn">{t('sync.offline')}</div>
      {offlineLessons.map((l) => <Link key={l.id} className="lesson-item available" to={`/aulas/${l.id}`}><span className="dot"><Icon name="play" size={16} /></span><span>{pick(l.title, lang)} <span className="muted small">· {pick(l.courseTitle, lang)}</span></span></Link>)}
      <Link className="btn secondary" to="/praticar/revisar">{t('practice.review')}</Link>
    </div>
  );
  const rec = d.recommendation;
  const st: ApiStreak | undefined = d.streak;
  const ts = streakState(st);
  const done = !!st?.studiedToday;
  const days = (n: number) => (n === 1 ? t('stats.day', { n }) : t('stats.days', { n }));
  const cta = rec.type === 'lesson'
    ? <Link className={`btn ${done ? 'secondary' : 'gold'} block`} to={`/aulas/${rec.lessonId}`}>{rec.reason === 'in_progress' ? t('learn.continueLesson') : t('learn.start')} <Icon name="arrow" size={18} /></Link>
    : rec.type === 'review'
      ? <Link className="btn gold block" to="/praticar/revisar">{t('practice.review')} <Icon name="arrow" size={18} /></Link>
      : <Link className="btn gold block" to="/catalogo">{t('learn.catalog')} <Icon name="arrow" size={18} /></Link>;
  return (
    <div className="stack">
      <h1>{t('learn.hello', { name: me?.displayName || '' })}</h1>
      {unit && rec.type === 'lesson' && (
        <section className="unit-banner" aria-labelledby="unit-title">
          <div>
            <p className="unit-k">{t('learn.unit', { n: unit.index + 1 })} · {pick(unit.course.title, lang)}</p>
            <h2 id="unit-title">{pick(unit.module.title, lang)}</h2>
            <p className="unit-sub">{pick(unit.module.summary, lang)}</p>
          </div>
          <Link className="unit-guide" to={`/cursos/${unit.course.id}`}><Icon name="brief" size={20} /> {t('learn.guide')}</Link>
        </section>
      )}
      <section className="today-row" data-state={ts} aria-label={t('stats.streak')}>
        <button type="button" className="streak-btn" data-state={ts} onClick={() => setPanel(true)}
          aria-label={t('streak.open', { n: days(st?.current ?? 0), state: done ? t('streak.todayDone') : t('streak.todayPending') })}>
          <StreakIcon state={ts} size={40} />
          <span className="streak-count"><RollingNumber value={st?.current ?? 0} /></span>
        </button>
        <div>
          <p className="today-state" data-done={done ? '' : undefined}>
            {done ? <Icon name="check" size={16} /> : <span className="today-dot" aria-hidden="true" />}
            {done ? t('streak.todayDone') : t('streak.todayPending')}
          </p>
          <p className="today-sub">{done ? t('streak.kept') : t('streak.keep')}</p>
          {freeze.covered && <p className="freeze-note"><FreezeIcon size={16} /> {t('streak.freezeUsed')}</p>}
        </div>
      </section>
      {unit && rec.type === 'lesson' ? (
        <section className="trail" aria-labelledby="trail-title">
          <h2 id="trail-title" className="sr-only">{t('learn.path')}</h2>
          <ol className="trail-path">
            {trailNodes(unit.module).map((l: any, i: number) => {
              const state = l.id === rec.lessonId ? 'current' : l.state === 'completed' ? 'done' : l.state === 'locked' ? 'locked' : 'open';
              const label = `${pick(l.title, lang)}. ${state === 'current' ? (rec.reason === 'in_progress' ? t('learn.continueLesson') : t('learn.start')) : t(`state.${l.state}` as any)}`;
              const face = <span className="trail-face" aria-hidden="true"><Icon name={state === 'done' ? 'check' : l.kind === 'challenge' ? 'trophy' : NODE_ICONS[i % NODE_ICONS.length]} size={32} /></span>;
              return (
                <li key={l.id} className={`trail-node is-${state}`} style={{ '--x': `${OFFSETS[i % OFFSETS.length]}px` } as CSSProperties}>
                  {state === 'current' && <span className="trail-bubble" aria-hidden="true">{rec.reason === 'in_progress' ? t('learn.continue') : t('learn.start')}</span>}
                  {state === 'locked'
                    ? <span className="trail-btn" role="img" aria-label={label}>{face}</span>
                    : <Link className="trail-btn" to={`/aulas/${l.id}`} aria-label={label}>{face}</Link>}
                  {state === 'current' && <span className="trail-ring" aria-hidden="true" />}
                </li>
              );
            })}
          </ol>
          <p className="trail-next">
            <strong>{pick(rec.title, lang)}</strong>
            <span>{t('common.minutes', { n: rec.estimatedMinutes })} · {t(`learn.reason.${rec.reason}` as any)}</span>
          </p>
          <Zolack move="wave" size="md" decorative className="trail-zolack" />
        </section>
      ) : (
        <section className="card learn-today" aria-labelledby="today">
          <p className="kicker" id="today">{t('learn.today')}</p>
          <Zolack move="wave" size="md" decorative className="learn-zolack" />
          <div className="today">
            <div>
              {rec.type === 'lesson' && (<>
                <h2>{pick(rec.title, lang)}</h2>
                <p className="small muted" style={{ margin: 0 }}>{pick(rec.courseTitle, lang)} · {t('common.minutes', { n: rec.estimatedMinutes })} · {t(`learn.reason.${rec.reason}` as any)}</p>
              </>)}
              {rec.type === 'review' && (<><h2>{t('learn.reviewCount', { n: rec.count })}</h2><p className="small muted" style={{ margin: 0 }}>{t(`learn.reason.${rec.reason}` as any)}</p></>)}
              {rec.type === 'choose_course' && <p style={{ margin: 0 }}>{t(`learn.reason.${rec.reason}` as any)}</p>}
            </div>
            <div>{cta}</div>
          </div>
        </section>
      )}
      {st && <StreakPanel streak={st} open={panel} onClose={() => setPanel(false)} />}
      {freeze.show && st && <ZolackModal kind="escudo" value={st.freezes} onClose={freeze.close} />}
      <Stats xp={d.totalXp} streak={d.streak} />
      {d.diagnostic?.status !== 'COMPLETED' && <Link to="/diagnostico" className="card row" style={{ textDecoration: 'none' }}><Icon name="compass" size={22} /> {t('learn.diagnosticCta')}</Link>}
      <section aria-labelledby="mycourses">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="mycourses">{t('learn.myCourses')}</h2>
          <div className="row"><Link to="/catalogo">{t('learn.catalog')}</Link><Link to="/trilhas">{t('learn.tracks')}</Link></div>
        </div>
        {!d.courses.length && <p className="muted">{t('learn.noCourses')}</p>}
        <div className="grid cols-2">
          {d.courses.map((c: any) => (
            <Link key={c.id} to={`/cursos/${c.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><strong>{pick(c.title, lang)}</strong><span className={`badge ${c.completeness === 'complete' ? 'ok' : 'gold'}`}>{c.completeness === 'complete' ? t('catalog.complete') : t('catalog.expanding')}</span></div>
              <RetroProgress value={c.completed} total={c.total} label={pick(c.title, lang)} />
              <div className="small muted">{t('learn.progress', { done: c.completed, total: c.total })}</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
