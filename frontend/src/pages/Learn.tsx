import { useEffect, useState } from 'react';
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

/** Uma proteção cobriu ontem: mostra o escudo uma vez por dia coberto. */
function useFreezeNotice(streak?: ApiStreak, account?: string) {
  const [show, setShow] = useState(false);
  const yesterday = streak ? new Date(Date.parse(`${streak.today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) : '';
  const covered = !!streak && (streak.protectedDays || []).includes(yesterday);
  const key = `codeck:shield:${account}:${yesterday}`;
  useEffect(() => {
    if (!covered) return;
    try { if (!localStorage.getItem(key)) setShow(true); } catch { setShow(true); }
  }, [covered, key]);
  const close = () => { setShow(false); try { localStorage.setItem(key, '1'); } catch { /* armazenamento indisponível */ } };
  return { covered, show, close };
}

export function Learn() {
  const { t, lang } = useI18n();
  const { me, offlineAccount } = useAuth();
  const [d, setD] = useState<any>(null);
  const [offlineLessons, setOfflineLessons] = useState<any[]>([]);
  const [panel, setPanel] = useState(false);
  useEffect(() => {
    api('/api/me/dashboard').then(setD).catch(() => setD({ offline: true }));
    // Cache seletivo automático: aulas em andamento, próxima aula e revisões previstas.
    if (me?.id) {
      api('/api/offline/bundle').then(async (b) => {
        for (const l of b.lessons) await cacheLesson(me.id!, l);
        if (b.review) await cachePractice(me.id!, b.review);
      }).catch(() => {});
      cachedLessons(me.id).then(setOfflineLessons).catch(() => {});
    }
  }, [me?.id]);
  const freeze = useFreezeNotice(d?.streak, me?.id);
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
  return (
    <div className="stack">
      <h1>{t('learn.hello', { name: me?.displayName || '' })}</h1>
      <section className="card" aria-labelledby="today">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <p className="kicker" id="today">{rec.type === 'lesson' && rec.reason === 'in_progress' ? t('learn.continueReading') : t('learn.today')}</p>
          <Zolack move="wave" size={84} decorative />
        </div>
        <div className="today">
          <button type="button" className="streak-btn" data-state={ts} onClick={() => setPanel(true)}
            aria-label={t('streak.open', { n: days(st?.current ?? 0), state: done ? t('streak.todayDone') : t('streak.todayPending') })}>
            <StreakIcon state={ts} size={44} />
            <span className="streak-count"><RollingNumber value={st?.current ?? 0} /><small>{(st?.current ?? 0) === 1 ? t('stats.day', { n: 1 }).replace(/^1 /, '') : t('stats.days', { n: 0 }).replace(/^0 /, '')}</small></span>
          </button>
          <div>
            <p className="today-state" data-done={done ? '' : undefined}>
              {done ? <Icon name="check" size={16} /> : <span className="today-dot" aria-hidden="true" />}
              {done ? t('streak.todayDone') : t('streak.todayPending')}
              <span className="today-sub">· {done ? t('streak.kept') : t('streak.keep')}</span>
            </p>
            {freeze.covered && <p className="freeze-note"><FreezeIcon size={16} /> {t('streak.freezeUsed')}</p>}
            {rec.type === 'lesson' && (<>
              <h2>{pick(rec.title, lang)}</h2>
              <p className="small muted" style={{ margin: 0 }}>{pick(rec.courseTitle, lang)} · {t('common.minutes', { n: rec.estimatedMinutes })} · {t(`learn.reason.${rec.reason}` as any)}</p>
            </>)}
            {rec.type === 'review' && (<><h2>{t('learn.reviewCount', { n: rec.count })}</h2><p className="small muted" style={{ margin: 0 }}>{t(`learn.reason.${rec.reason}` as any)}</p></>)}
            {rec.type === 'choose_course' && <p style={{ margin: 0 }}>{t(`learn.reason.${rec.reason}` as any)}</p>}
          </div>
          <div>
            {rec.type === 'lesson' && <Link className={`btn ${done ? 'secondary' : 'gold'} block`} to={`/aulas/${rec.lessonId}`}>{rec.reason === 'in_progress' ? t('learn.continueLesson') : t('learn.start')} <Icon name="arrow" size={18} /></Link>}
            {rec.type === 'review' && <Link className="btn gold block" to="/praticar/revisar">{t('practice.review')} <Icon name="arrow" size={18} /></Link>}
            {rec.type === 'choose_course' && <Link className="btn gold block" to="/catalogo">{t('learn.catalog')} <Icon name="arrow" size={18} /></Link>}
          </div>
        </div>
      </section>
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
              <div className="progress" style={{ margin: '10px 0 6px' }} role="progressbar" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={c.completed} aria-label={pick(c.title, lang)}><span style={{ width: `${c.total ? (c.completed / c.total) * 100 : 0}%` }} /></div>
              <div className="small muted">{t('learn.progress', { done: c.completed, total: c.total })}</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
