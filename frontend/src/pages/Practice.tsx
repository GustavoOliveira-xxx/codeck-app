import { useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api, isOfflineError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { eventId, timezone } from '../lib/ids';
import { pick } from '../lib/loc';
import { cachedPractice, enqueue } from '../lib/offline';
import { refreshPending } from '../lib/sync';
import { ExerciseRunner } from '../components/ExerciseRunner';
import { Zolack } from '../components/Zolack';
import { Icon } from '../components/Icon';

function Hub() {
  const { t } = useI18n();
  return (
    <div>
      <h1>{t('practice.title')}</h1>
      <div className="grid cols-3">
        {([['treinar', 'train', 'practice'], ['revisar', 'review', 'review'], ['debug', 'debug', 'wrench']] as const).map(([path, key, icon]) => (
          <Link key={key} to={`/praticar/${path}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div style={{ color: 'var(--gold-tx)' }}><Icon name={icon} size={34} /></div>
            <h2>{t(`practice.${key}` as any)}</h2>
            <p className="small muted">{t(`practice.${key}Text` as any)}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Setup({ mode }: { mode: 'train' | 'review' | 'debug' }) {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [courses, setCourses] = useState<any[]>([]);
  const [courseId, setCourseId] = useState('');
  const [competency, setCompetency] = useState('');
  const [minutes, setMinutes] = useState(5);
  const [session, setSession] = useState<any>(null);
  const [error, setError] = useState('');
  const [comps, setComps] = useState<any[]>([]);
  useEffect(() => { if (mode !== 'review') api('/api/catalog').then((c) => setCourses(c.filter((x: any) => x.following || x.completedLessons > 0))).catch(() => {}); }, [mode]);
  useEffect(() => { if (courseId) api(`/api/courses/${courseId}`).then((c) => setComps(c.competencies || [])); else setComps([]); setCompetency(''); }, [courseId]);
  const start = async () => {
    setError('');
    try {
      setSession(await api('/api/practice/sessions', { method: 'POST', body: { mode, courseId: courseId || null, competencyId: competency || null, minutes } }));
    } catch (e) {
      if (isOfflineError(e) && mode === 'review' && me?.id) {
        const cached = await cachedPractice(me.id, 'review');
        if (cached) { setSession({ ...cached, offline: true }); return; }
      }
      setError(isOfflineError(e) ? t('err.network') : t('common.error'));
    }
  };
  useEffect(() => { if (mode === 'review') start(); }, [mode]);
  if (session) return <Runner session={session} onDone={() => setSession(null)} />;
  return (
    <div className="card">
      <h1>{t(`practice.${mode}` as any)}</h1>
      <p className="muted">{t(`practice.${mode}Text` as any)}</p>
      {error && <div className="alert error" role="alert">{error}</div>}
      {mode !== 'review' && (<>
        <div className="field">
          <label htmlFor="pc">{t('practice.course')}</label>
          <select id="pc" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">{t('practice.allCourses')}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{pick(c.title, lang)}</option>)}
          </select>
        </div>
        {mode === 'train' && comps.length > 0 && (
          <div className="field">
            <label htmlFor="pk">{t('practice.competency')}</label>
            <select id="pk" value={competency} onChange={(e) => setCompetency(e.target.value)}>
              <option value="">{t('practice.any')}</option>
              {comps.map((k) => <option key={k.id} value={k.id}>{pick(k.title, lang)}</option>)}
            </select>
          </div>
        )}
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600 }}>{t('practice.duration')}</legend>
          <div className="row">
            {[3, 5, 10, 15, 0].map((m) => <label key={m} className="opt" style={{ minHeight: 44 }}><input type="radio" name="min" checked={minutes === m} onChange={() => setMinutes(m)} />{m ? t('common.minutes', { n: m }) : t('practice.free')}</label>)}
          </div>
        </fieldset>
        <button className="btn" onClick={start}>{t('practice.go')}</button>
      </>)}
    </div>
  );
}

function Runner({ session, onDone }: { session: any; onDone: () => void }) {
  const { t } = useI18n();
  const { me } = useAuth();
  const nav = useNavigate();
  const [idx, setIdx] = useState(0);
  const [summary, setSummary] = useState<any>(null);
  const [items, setItems] = useState<any[]>(() => (session.items || []).map((it: any) => ({ ...it, fix: false })));
  const [correct, setCorrect] = useState(0);
  const total = (session.items || []).length;
  if (!items.length) return (
    <div className="card celebrate">
      <Zolack move="idle" size="md" />
      <p>{t('practice.allSeen')}</p>
      <Link className="btn" to="/aprender">{t('nav.learn')}</Link>
    </div>
  );
  const finish = async () => {
    const payload = { clientEventId: eventId(), occurredAt: new Date().toISOString() };
    try {
      setSummary(await api(`/api/practice/sessions/${session.id}/complete`, { method: 'POST', body: payload }));
    } catch (e) {
      if (isOfflineError(e) && me?.id) {
        await enqueue(me.id, { type: 'session_complete', sessionId: session.id, timezone: timezone(), ...payload });
        await refreshPending();
        setSummary({ offline: true, items: items.length });
      }
    }
  };
  if (summary) return (
    <div className="card celebrate" aria-live="polite">
      <Zolack move="celebrate" size="lg" />
      {summary.offline ? <p>{t('lesson.offlineGraded')}</p> : <p className="kpi">{t('practice.summary', { correct: summary.correct, items: summary.items })}</p>}
      {summary.xpAwarded > 0 && <p className="kpi" style={{ color: 'var(--gold-600)' }}>{t('lesson.xp', { n: summary.xpAwarded })}</p>}
      {summary.valid === false && <p className="small">{t('practice.invalid')}</p>}
      <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={onDone}>{t('practice.go')}</button><button className="btn ghost" onClick={() => nav('/aprender')}>{t('nav.learn')}</button></div>
    </div>
  );
  const it = items[idx];
  const submit = (p: any) => api(`/api/practice/sessions/${session.id}/attempts`, { method: 'POST', body: { ...p, courseId: it.courseId, courseVersion: it.courseVersion } });
  return (
    <article className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>{t(`practice.${session.mode}` as any)}</h1>
        {it.fix ? <span className="mistake-tag"><Icon name="reset" size={16} /> {t('lesson.previousMistake')}</span>
          : <span className="small muted">{t('lesson.exercise', { n: Math.min(idx + 1, total), total })}</span>}
      </div>
      <div className="progress" aria-hidden="true" style={{ margin: '12px 0' }}><span style={{ width: `${(correct / Math.max(1, total)) * 100}%` }} /></div>
      <ExerciseRunner key={it.exercise.id + idx} ex={it.exercise} submit={submit} singleAttempt
        offline={me?.id ? { account: me.id, courseId: it.courseId, courseVersion: it.courseVersion, sessionId: session.id } : null}
        onResult={(r) => { if (r.correct) setCorrect((n) => n + 1); else setItems((list) => [...list, { ...it, fix: true }]); }}
        onNext={() => (idx < items.length - 1 ? setIdx(idx + 1) : finish())} />
      <button className="btn ghost small" style={{ marginTop: 12 }} onClick={finish}>{t('common.close')}</button>
    </article>
  );
}

export function Practice() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="treinar" element={<Setup mode="train" />} />
      <Route path="revisar" element={<Setup mode="review" />} />
      <Route path="debug" element={<Setup mode="debug" />} />
    </Routes>
  );
}
