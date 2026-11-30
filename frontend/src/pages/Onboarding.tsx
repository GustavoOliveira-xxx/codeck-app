import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { pick } from '../lib/loc';
import { Zolack } from '../components/Zolack';
import { ExerciseInput, ExercisePrompt, isAnswered, useAnswer } from '../components/ExerciseView';
import { Markdown } from '../components/Markdown';

const INTERESTS = ['web', 'backend', 'mobile', 'data', 'games', 'automation'];
const LANGS = ['Java', 'JavaScript', 'TypeScript', 'Python', 'C', 'C++', 'C#', 'SQL', 'HTML', 'CSS', 'Git'];
const DIFFS = ['logic', 'syntax', 'errors', 'english', 'time'];

function Chips({ options, value, onChange, label, render }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label: string; render?: (o: string) => string }) {
  return (
    <fieldset className="field" style={{ border: 0, padding: 0 }}>
      <legend style={{ fontWeight: 600, marginBottom: 6 }}>{label}</legend>
      <div className="row">
        {options.map((o) => (
          <label key={o} className="opt" style={{ minHeight: 44, padding: '6px 12px' }}>
            <input type="checkbox" checked={value.includes(o)} onChange={(e) => onChange(e.target.checked ? [...value, o] : value.filter((x) => x !== o))} />
            {render ? render(o) : o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Onboarding() {
  const { t, lang } = useI18n();
  const { refresh } = useAuth();
  const nav = useNavigate();
  const [p, setP] = useState<any>({ experience: '', goal: '', interests: [], knownLanguages: [], difficulties: [], startChoice: 'zero' });
  useEffect(() => { api('/api/me/profile').then((x) => x && x.experience && setP({ ...p, ...x })).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const interestLabel = (o: string) => ({ web: lang === 'en' ? 'Web' : 'Web', backend: 'Back-end', mobile: 'Mobile', data: lang === 'en' ? 'Data' : 'Dados', games: lang === 'en' ? 'Games' : 'Jogos', automation: lang === 'en' ? 'Automation' : 'Automação' } as any)[o];
  const save = async () => {
    await api('/api/me/profile', { method: 'PUT', body: p });
    await refresh();
    nav(p.startChoice === 'diagnostic' ? '/diagnostico' : '/catalogo', { replace: true });
  };
  return (
    <div className="card" style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="row"><Zolack move="idle" size={96} /><h1>{t('onb.title')}</h1></div>
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend style={{ fontWeight: 600 }}>{t('onb.experience')}</legend>
        {['none', 'beginner', 'intermediate', 'professional'].map((x) => <label key={x} className="check"><input type="radio" name="exp" checked={p.experience === x} onChange={() => setP({ ...p, experience: x })} />{t(`onb.exp.${x}` as any)}</label>)}
      </fieldset>
      <div className="field">
        <label htmlFor="goal">{t('onb.goal')}</label>
        <select id="goal" value={p.goal || ''} onChange={(e) => setP({ ...p, goal: e.target.value })}>
          <option value="">{t('ex.choose')}</option>
          {['career', 'school', 'work', 'hobby', 'interview_prep', 'other'].map((g) => <option key={g} value={g}>{t(`onb.goal.${g}` as any)}</option>)}
        </select>
      </div>
      <Chips label={t('onb.interests')} options={INTERESTS} value={p.interests} onChange={(v) => setP({ ...p, interests: v })} render={interestLabel} />
      <Chips label={t('onb.known')} options={LANGS} value={p.knownLanguages} onChange={(v) => setP({ ...p, knownLanguages: v })} />
      <Chips label={t('onb.difficulties')} options={DIFFS} value={p.difficulties} onChange={(v) => setP({ ...p, difficulties: v })} render={(o) => t(`onb.diff.${o}` as any)} />
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend style={{ fontWeight: 600 }}>{t('onb.start')}</legend>
        <div className="grid cols-2">
          <label className="opt"><input type="radio" name="start" checked={p.startChoice === 'zero'} onChange={() => setP({ ...p, startChoice: 'zero' })} /><span><strong>{t('onb.zero')}</strong><br /><span className="small muted">{t('onb.zeroText')}</span></span></label>
          <label className="opt"><input type="radio" name="start" checked={p.startChoice === 'diagnostic'} onChange={() => setP({ ...p, startChoice: 'diagnostic' })} /><span><strong>{t('onb.diag')}</strong><br /><span className="small muted">{t('onb.diagText')}</span></span></label>
        </div>
      </fieldset>
      <button className="btn block" onClick={save}>{t('onb.finish')}</button>
    </div>
  );
}

export function Diagnostic() {
  const { t, lang } = useI18n();
  const [state, setState] = useState<any>(null);
  const [last, setLast] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const q = state?.question;
  const [answer, setAnswer] = useAnswer(q || { type: 'multiple_choice' });
  const load = () => {
    setFailed(false);
    return api('/api/diagnostic', { signal: AbortSignal.timeout(20000) }).then(setState).catch(() => setFailed(true));
  };
  useEffect(() => { load(); }, []);
  if (!state) return failed ? <button className="btn" onClick={load}>{t('diag.retry')}</button> : <p className="muted">{t('common.loading')}</p>;
  const start = async (restart = false) => { setLast(null); setState(await api(`/api/diagnostic/start?restart=${restart}`, { method: 'POST' })); };
  const send = async () => {
    if (busy || !q || !isAnswered(q, answer)) return;
    setBusy(true);
    setLast(null);
    try {
      if (failed) {
        const saved = await api('/api/diagnostic', { signal: AbortSignal.timeout(15000) });
        if (saved.question?.id !== q.id || saved.answered !== state.answered) {
          setState(saved);
          setFailed(false);
          return;
        }
      }
      const r = await api('/api/diagnostic/answer', { method: 'POST', body: { questionId: q.id, answer }, signal: AbortSignal.timeout(20000) });
      setLast(r.lastResult);
      setState(r);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  if (state.status === 'COMPLETED') return (
    <div className="card celebrate">
      <Zolack move="celebrate" size={150} />
      <h1>{t('diag.done')}</h1>
      <p>{t(`diag.level.${state.level}` as any)}</p>
      <div className="row" style={{ justifyContent: 'center' }}><Link className="btn" to="/catalogo">{t('learn.catalog')}</Link><button className="btn ghost" onClick={() => start(true)}>{t('diag.redo')}</button></div>
    </div>
  );
  if (state.status === 'NOT_STARTED' || (state.status === 'SKIPPED' && !last)) return (
    <div className="card">
      <div className="row"><Zolack move="think" size={110} /><div><h1>{t('diag.title')}</h1><p>{t('diag.intro')}</p></div></div>
      <div className="row"><button className="btn" onClick={() => start(false)}>{state.status === 'SKIPPED' ? t('diag.resume') : t('diag.start')}</button><Link className="btn ghost" to="/aprender">{t('diag.skip')}</Link></div>
    </div>
  );
  return (
    <div className="card">
      <p className="muted small">{t('diag.progress', { n: state.answered + 1, total: state.length })}</p>
      <div className="progress" aria-hidden="true"><span style={{ width: `${(state.answered / state.length) * 100}%` }} /></div>
      {last && <div className={`feedback ${last.correct ? 'ok' : 'bad'}`} role="status"><strong>{t('diag.previous')} {last.correct ? t('lesson.correct') : t('lesson.incorrect')}</strong> <Markdown text={pick(last.explanation, lang)} /></div>}
      {q && (<>
        <div style={{ marginTop: 16 }}><ExercisePrompt ex={q} /></div>
        <ExerciseInput ex={q} value={answer} onChange={setAnswer} onSubmit={send} disabled={busy} />
        {q.type === 'debug' && !isAnswered(q, answer) && <p role="status">{t(answer?.line > 0 ? 'diag.selectFix' : 'diag.selectLine')}</p>}
        {failed && !busy && <p role="alert">{t('diag.unsure')}</p>}
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn ghost" disabled={busy} onClick={async () => { await api('/api/diagnostic/skip', { method: 'POST' }); location.assign('/aprender'); }}>{t('diag.skip')}</button>
          <button className="btn" disabled={busy || !isAnswered(q, answer)} onClick={send}>{t(busy ? 'diag.sending' : failed ? 'diag.retry' : 'lesson.check')}</button>
        </div>
      </>)}
    </div>
  );
}
