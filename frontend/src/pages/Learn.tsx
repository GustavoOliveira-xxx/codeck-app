import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { pick } from '../lib/loc';
import { cacheLesson, cachePractice, cachedLessons } from '../lib/offline';
import { Zolack } from '../components/Zolack';

export function Stats({ xp, streak }: { xp: number; streak: any }) {
  const { t } = useI18n();
  const days = (n: number) => (n === 1 ? t('stats.day', { n }) : t('stats.days', { n }));
  return (
    <div className="grid cols-4">
      <div className="card"><div className="muted small">{t('stats.xp')}</div><div className="kpi">⭐ {xp}</div></div>
      <div className="card"><div className="muted small">{t('stats.streak')}</div><div className="kpi">🔥 {days(streak?.current ?? 0)}</div><div className="small muted">{streak?.studiedToday ? t('stats.studiedToday') : t('stats.notToday')}</div></div>
      <div className="card"><div className="muted small">{t('stats.best')}</div><div className="kpi">🏆 {days(streak?.best ?? 0)}</div></div>
      <div className="card"><div className="muted small">{t('stats.freezes')}</div><div className="kpi">🛡️ {streak?.freezes ?? 0}</div></div>
    </div>
  );
}

export function Learn() {
  const { t, lang } = useI18n();
  const { me, offlineAccount } = useAuth();
  const [d, setD] = useState<any>(null);
  const [offlineLessons, setOfflineLessons] = useState<any[]>([]);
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
  if (!d) return <p className="muted" role="status">{t('common.loading')}</p>;
  if (d.offline || offlineAccount) return (
    <div className="stack">
      <h1>{t('learn.hello', { name: me?.displayName || '' })}</h1>
      <div className="alert warn">{t('sync.offline')}</div>
      {offlineLessons.map((l) => <Link key={l.id} className="lesson-item available" to={`/aulas/${l.id}`}><span className="dot">▶</span><span>{pick(l.title, lang)} <span className="muted small">· {pick(l.courseTitle, lang)}</span></span></Link>)}
      <Link className="btn secondary" to="/praticar/revisar">{t('practice.review')}</Link>
    </div>
  );
  const rec = d.recommendation;
  return (
    <div className="stack">
      <h1>{t('learn.hello', { name: me?.displayName || '' })}</h1>
      <section className="card hero" aria-labelledby="today">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div style={{ flex: '1 1 260px' }}>
            <h2 id="today">{t('learn.today')}</h2>
            {rec.type === 'lesson' && (<>
              <p style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>{pick(rec.title, lang)}</p>
              <p className="small">{pick(rec.courseTitle, lang)} · {t('common.minutes', { n: rec.estimatedMinutes })}</p>
              <p className="small">{t(`learn.reason.${rec.reason}` as any)}</p>
              <Link className="btn gold" to={`/aulas/${rec.lessonId}`}>{rec.reason === 'in_progress' ? t('learn.resume') : t('learn.start')}</Link>
            </>)}
            {rec.type === 'review' && (<>
              <p style={{ fontSize: '1.15rem', fontWeight: 700 }}>{t('learn.reviewCount', { n: rec.count })}</p>
              <p className="small">{t(`learn.reason.${rec.reason}` as any)}</p>
              <Link className="btn gold" to="/praticar/revisar">{t('practice.review')}</Link>
            </>)}
            {rec.type === 'choose_course' && (<><p>{t(`learn.reason.${rec.reason}` as any)}</p><Link className="btn gold" to="/catalogo">{t('learn.catalog')}</Link></>)}
          </div>
          <Zolack move={rec.type === 'review' ? 'think' : d.streak?.current > 0 ? 'heart' : 'wave'} size={130} />
        </div>
      </section>
      <Stats xp={d.totalXp} streak={d.streak} />
      {d.diagnostic?.status !== 'COMPLETED' && <Link to="/diagnostico" className="card" style={{ display: 'block', textDecoration: 'none' }}>🧭 {t('learn.diagnosticCta')}</Link>}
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
