import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useI18n, type Lang } from '../i18n';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { pick } from '../lib/loc';
import { CodeBlock } from '../components/CodeBlock';
import { Markdown } from '../components/Markdown';
import { Icon } from '../components/Icon';

function LangBadges({ langs }: { langs: string[] }) {
  const { t, lang } = useI18n();
  const missing = !langs?.includes(lang);
  return (
    <span className="row" style={{ gap: 4 }}>
      {(langs || []).map((l) => <span key={l} className="badge brand" title={t(`lang.${l}` as any)}>{l === 'pt-BR' ? 'PT' : 'EN'}</span>)}
      {missing && langs?.length ? <span className="badge gold">{t('common.onlyIn', { lang: t(`lang.${langs[0]}` as any) })}</span> : null}
    </span>
  );
}

export function Catalog() {
  const { t, lang } = useI18n();
  const [courses, setCourses] = useState<any[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { api('/api/catalog').then(setCourses).catch(() => setError(true)); }, []);
  if (error) return <div className="alert error">{t('common.error')}</div>;
  if (!courses) return <p className="muted" role="status">{t('common.loading')}</p>;
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between' }}><h1>{t('catalog.title')}</h1><Link to="/trilhas">{t('learn.tracks')} →</Link></div>
      <div className="grid cols-2">
        {courses.map((c) => (
          <Link key={c.id} to={`/cursos/${c.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>{pick(c.title, lang)}</h2>
              <span className={`badge ${c.completeness === 'complete' ? 'ok' : 'gold'}`}>{c.completeness === 'complete' ? t('catalog.complete') : t('catalog.expanding')}</span>
            </div>
            <p className="small muted" style={{ margin: '6px 0' }}>{pick(c.standard, lang)} · {t('common.version', { v: c.version })}</p>
            <p className="small">{pick(c.description, lang)}</p>
            <div className="row small muted">
              <span>{t('common.lessons', { n: c.lessonCount })}</span>
              <span>{t('common.exercises', { n: c.exerciseCount })}</span>
              <span>{c.modules.filter((m: any) => m.status === 'available').length}/{c.modules.length} {t('catalog.modules').toLowerCase()}</span>
              <LangBadges langs={c.languages} />
              {c.following && <span className="badge ok">{t('catalog.following')}</span>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function stateIcon(s: string) { return s === 'completed' ? <Icon name="check" size={18} /> : s === 'locked' ? <Icon name="shield" size={16} /> : s === 'in_progress' ? <Icon name="bookmark" size={16} /> : <Icon name="play" size={16} />; }

function LessonLink({ l }: { l: any }) {
  const { t, lang } = useI18n();
  const locked = l.state === 'locked';
  const content = (
    <>
      <span className="dot" aria-hidden="true">{stateIcon(l.state)}</span>
      <span style={{ flex: 1 }}>
        <strong>{pick(l.title, lang)}</strong><br />
        <span className="small muted">{t(`kind.${l.kind}` as any)} · {t('common.minutes', { n: l.minutes })} · {t(`state.${l.state}` as any)}{l.score != null ? ` · ${Math.round(l.score * 100)}%` : ''}</span>
      </span>
    </>
  );
  return locked ? <div className={`lesson-item ${l.state}`} aria-disabled="true">{content}</div> : <Link className={`lesson-item ${l.state}`} to={`/aulas/${l.id}`}>{content}</Link>;
}

export function CoursePage() {
  const { courseId } = useParams();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [c, setC] = useState<any>(null);
  const [error, setError] = useState(false);
  const load = () => api(`/api/courses/${courseId}`).then(setC).catch(() => setError(true));
  useEffect(() => { load(); }, [courseId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <div className="alert error">{t('common.error')}</div>;
  if (!c) return <p className="muted" role="status">{t('common.loading')}</p>;
  const follow = async () => { await api(`/api/me/courses/${courseId}/follow`, { method: c.following ? 'DELETE' : 'POST' }); load(); };
  return (
    <div className="stack">
      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 style={{ margin: 0 }}>{pick(c.title, lang)}</h1>
          <span className={`badge ${c.completeness === 'complete' ? 'ok' : 'gold'}`}>{c.completeness === 'complete' ? t('catalog.complete') : t('catalog.expanding')}</span>
        </div>
        <p>{pick(c.description, lang)}</p>
        <p className="small"><strong>{t('catalog.standard')}:</strong> {pick(c.standard, lang)} · {t('common.version', { v: c.version })} · <LangBadges langs={c.languages} /></p>
        {me?.authenticated ? <button className={`btn ${c.following ? 'ghost' : ''}`} onClick={follow}>{c.following ? t('catalog.unfollow') : t('catalog.follow')}</button> : <Link className="btn" to="/cadastro">{t('landing.cta')}</Link>}
      </section>
      <div className="grid cols-2">
        <section className="card"><h2>{t('catalog.objectives')}</h2><ul>{(c.objectives || []).map((o: any, i: number) => <li key={i}>{pick(o, lang)}</li>)}</ul></section>
        <section className="card">
          <h2>{t('catalog.prereqs')}</h2><ul>{(c.prerequisites || []).map((o: any, i: number) => <li key={i}>{pick(o, lang)}</li>)}</ul>
          {c.versionCheck && <><h3>{t('catalog.checkVersion')}</h3><CodeBlock code={c.versionCheck.command} numbered={false} /><Markdown text={pick(c.versionCheck.notes, lang)} /></>}
        </section>
      </div>
      {c.changelog && <div className="alert"><strong>{t('catalog.changelog')}:</strong> {pick(c.changelog, lang)}</div>}
      <h2>{t('catalog.modules')}</h2>
      {c.structure.map((m: any) => (
        <section key={m.id} className="card" aria-labelledby={`m-${m.id}`}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 id={`m-${m.id}`} style={{ margin: 0 }}>{pick(m.title, lang)}</h3>
            <span className="row" style={{ gap: 6 }}><LangBadges langs={m.languages} />{m.status !== 'available' && <span className="badge gold">{t('catalog.moduleExpanding')}</span>}</span>
          </div>
          <p className="small muted">{pick(m.summary, lang)}</p>
          {(m.languages || []).includes(lang as Lang) ? null : <p className="small">{t('common.fallback')}</p>}
          <div className="stack">
            {m.units.map((u: any) => (
              <div key={u.id} className="stack" style={{ gap: 8 }}>
                <div className="small muted" style={{ fontWeight: 700 }}>{pick(u.title, lang)}</div>
                {u.lessons.map((l: any) => <LessonLink key={l.id} l={l} />)}
              </div>
            ))}
            {m.challenge && <div><div className="small muted">{t('catalog.challengeHint')}</div><LessonLink l={m.challenge} /></div>}
          </div>
        </section>
      ))}
      {c.finalAssessment && <section className="card"><h2>{t('catalog.final')}</h2><LessonLink l={c.finalAssessment} /></section>}
      {c.projects?.length > 0 && <section className="card"><h2>{t('catalog.projects')}</h2>{c.projects.map((p: any) => <div key={p.id}><strong>{pick(p.title, lang)}</strong><p className="small">{pick(p.description, lang)}</p></div>)}</section>}
    </div>
  );
}

export function Tracks() {
  const { t, lang } = useI18n();
  const [tracks, setTracks] = useState<any[] | null>(null);
  useEffect(() => { api('/api/tracks').then(setTracks).catch(() => setTracks([])); }, []);
  if (!tracks) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div>
      <h1>{t('tracks.title')}</h1>
      <div className="grid cols-2">
        {tracks.map((tr) => (
          <section key={tr.id} className="card">
            <h2>{pick(tr.title, lang)}</h2>
            <p className="small">{pick(tr.description, lang)}</p>
            <ol className="small">
              {tr.steps.map((s: any) => <li key={s.courseId + s.moduleId}><Link to={`/cursos/${s.courseId}`}>{pick(s.courseTitle, lang)}</Link>: {pick(s.moduleTitle, lang)} {s.cleared && <span className="badge ok">{t('tracks.cleared')}</span>}</li>)}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
