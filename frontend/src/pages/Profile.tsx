import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { pick } from '../lib/loc';
import { Stats } from './Learn';
import { useErrorText } from './Auth';
import { Icon } from '../components/Icon';

const TABS = ['overview', 'achievements', 'certificates', 'evolution', 'history', 'preferences', 'privacy', 'sessions'] as const;

export function Profile() {
  const { t } = useI18n();
  const { me, logout } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{me?.displayName}</h1>
        <button className="btn ghost small" onClick={async () => { await logout(); location.assign('/'); }}>{t('common.signout')}</button>
      </div>
      <div className="tabs" role="tablist" aria-label={t('profile.title')}>
        {TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} aria-controls={`panel-${k}`} id={`tab-${k}`} onClick={() => setTab(k)}>{t(`profile.${k}` as any)}</button>)}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <Overview />}
        {tab === 'achievements' && <Achievements />}
        {tab === 'certificates' && <Certificates />}
        {tab === 'evolution' && <Evolution />}
        {tab === 'history' && <History />}
        {tab === 'preferences' && <Preferences />}
        {tab === 'privacy' && <Privacy />}
        {tab === 'sessions' && <Sessions />}
      </div>
    </div>
  );
}

function Overview() {
  const { t } = useI18n();
  const [r, setR] = useState<any>(null);
  useEffect(() => { api('/api/me/rewards').then(setR); }, []);
  if (!r) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="stack">
      <Stats xp={r.totalXp} streak={r.streak} />
      <div className="card">
        <h2>{t('profile.about')}</h2>
        <div className="row"><Link className="btn secondary small" to="/boas-vindas">{t('onb.title')}</Link><Link className="btn secondary small" to="/diagnostico">{t('diag.redo')}</Link></div>
      </div>
    </div>
  );
}

function Achievements() {
  const { t } = useI18n();
  const [r, setR] = useState<any>(null);
  const [showName, setShowName] = useState(false);
  const load = () => api('/api/me/rewards').then(setR);
  useEffect(() => { load(); }, []);
  if (!r) return <p className="muted">{t('common.loading')}</p>;
  const owned = new Map(r.achievements.map((a: any) => [a.code, a.awarded_at]));
  const share = async (code: string) => { await api('/api/me/shares', { method: 'POST', body: { kind: 'achievement', ref: code, showName } }); load(); };
  return (
    <div className="stack">
      <label className="check"><input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />{t('profile.shareName')}</label>
      <div className="grid cols-3">
        {r.allAchievements.map((code: string) => (
          <div key={code} className="card" style={{ opacity: owned.has(code) ? 1 : 0.5 }}>
            <div style={{ color: owned.has(code) ? 'var(--gold-tx)' : 'var(--text-muted)' }}><Icon name={owned.has(code) ? 'medal' : 'shield'} size={30} /></div>
            <strong>{t(`ach.${code}` as any)}</strong>
            {owned.has(code) && <div><button className="btn small secondary" onClick={() => share(code)}>{t('profile.share')}</button></div>}
          </div>
        ))}
      </div>
      {r.shares.length > 0 && (
        <div className="card">
          <h2>{t('profile.share')}</h2>
          <ul>{r.shares.map((s: any) => (
            <li key={s.id} className="small">
              {s.kind === 'achievement' ? t(`ach.${s.ref}` as any) : s.ref} · {s.revoked_at ? <span className="muted">revogado</span> : (<>
                <a href={`/c/${s.id}`} target="_blank" rel="noreferrer">{location.origin}/c/{s.id}</a>{' '}
                <button className="btn small ghost" onClick={async () => { await api(`/api/me/shares/${s.id}`, { method: 'DELETE' }); load(); }}>{t('profile.revoke')}</button>
              </>)}
            </li>
          ))}</ul>
        </div>
      )}
    </div>
  );
}

function Certificates() {
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => api('/api/me/certificates').then(setD);
  useEffect(() => { load(); }, []);
  if (!d) return <p className="muted">{t('common.loading')}</p>;
  const issue = async (courseId: string) => { try { await api('/api/me/certificates', { method: 'POST', body: { courseId, publicFields: ['name'] } }); load(); } catch (e) { setError(errText(e)); } };
  const fields = async (code: string, f: string[]) => { await api(`/api/me/certificates/${code}/public-fields`, { method: 'PUT', body: { publicFields: f } }); load(); };
  return (
    <div className="stack">
      {error && <div className="alert error">{error}</div>}
      {d.certificates.map((c: any) => {
        const f = (c.public_fields || '').split(',').filter(Boolean);
        return (
          <div key={c.code} className="card">
            <h2><Icon name="trophy" size={20} /> {c.course_id} · v{c.course_version}</h2>
            <p className="small">{t('cert.issued')}: {new Date(c.issued_at).toLocaleDateString(lang)} · <code>{c.code}</code></p>
            <p className="small">{t('profile.verify')}: <a href={`/verificar/${c.code}`}>{location.origin}/verificar/{c.code}</a></p>
            <fieldset style={{ border: 0, padding: 0 }}>
              <legend className="small" style={{ fontWeight: 700 }}>{t('profile.publicFields')}</legend>
              {['name', 'score'].map((k) => <label key={k} className="check"><input type="checkbox" checked={f.includes(k)} onChange={(e) => fields(c.code, e.target.checked ? [...f, k] : f.filter((x: string) => x !== k))} />{t(`profile.field.${k}` as any)}</label>)}
            </fieldset>
            <p className="small muted">{t('cert.nature')}</p>
          </div>
        );
      })}
      {d.eligibility.filter((e: any) => !d.certificates.some((c: any) => c.course_id === e.courseId)).map((e: any) => (
        <div key={e.courseId} className="card row" style={{ justifyContent: 'space-between' }}>
          <div><strong>{pick(e.title, lang)}</strong><div className="small muted">{e.eligible ? t('profile.eligible') : e.missing.map((m: string) => t(`profile.missing.${m}` as any)).join(' · ')}</div></div>
          <button className="btn small" disabled={!e.eligible} onClick={() => issue(e.courseId)}>{t('profile.issue')}</button>
        </div>
      ))}
    </div>
  );
}

function Evolution() {
  const { t, lang } = useI18n();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api('/api/me/evolution').then(setD); }, []);
  if (!d) return <p className="muted">{t('common.loading')}</p>;
  const level = (l: string) => t(l === 'strong' ? 'profile.strong' : l === 'developing' ? 'profile.developing' : 'profile.reviewLevel');
  return (
    <div className="stack">
      <div className="card"><p>{t('learn.reviewCount', { n: d.dueReviews })} · {t('profile.upcoming', { n: d.upcomingReviews })}</p></div>
      <div className="card">
        <h2>{t('profile.studied')}</h2>
        <ul>{d.studied.map((s: any) => <li key={s.competencyId}><strong>{pick(s.title, lang) || s.competencyId}</strong>: {level(s.level)} ({Math.round(s.confidence * 100)}%)</li>)}</ul>
      </div>
      <div className="card">
        <h2>{t('profile.toReview')}</h2>
        {d.toReview.length ? <ul>{d.toReview.map((s: any) => <li key={s.competencyId}>{pick(s.title, lang) || s.competencyId}</li>)}</ul> : <p className="muted">—</p>}
        <Link className="btn secondary small" to="/praticar/revisar">{t('practice.review')}</Link>
      </div>
    </div>
  );
}

function History() {
  const { t, lang } = useI18n();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api('/api/me/history').then(setD); }, []);
  if (!d) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="card table-wrap">
      <table>
        <thead><tr><th>{t('cert.issued')}</th><th>{t('practice.course')}</th><th>{t('lesson.exercise', { n: '', total: '' }).replace(/\s+de\s*$|\s+of\s*$/, '')}</th><th>✓</th></tr></thead>
        <tbody>{d.attempts.map((a: any, i: number) => <tr key={i}><td>{new Date(a.occurred_at).toLocaleString(lang)}</td><td>{a.course_id}</td><td><code>{a.exercise_id}</code> <span className="muted small">({a.mode})</span></td><td>{a.correct ? '✓' : '✗'}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Preferences() {
  const { t, setLang } = useI18n();
  const { refresh } = useAuth();
  const [p, setP] = useState<any>(null);
  const [push, setPush] = useState<{ enabled: boolean; publicKey: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api('/api/me/preferences').then(setP); api('/api/push/config').then(setPush).catch(() => {}); }, []);
  if (!p) return <p className="muted">{t('common.loading')}</p>;
  const zones = (Intl as any).supportedValuesOf ? (Intl as any).supportedValuesOf('timeZone') as string[] : [p.timezone];
  const save = async () => {
    setError('');
    try {
      const np = await api('/api/me/preferences', { method: 'PUT', body: p });
      setP(np); setLang(np.uiLocale); setSaved(true); setTimeout(() => setSaved(false), 2000); await refresh();
    } catch (e) { setError(e instanceof ApiError ? e.message : t('common.error')); }
  };
  const enablePush = async (on: boolean) => {
    setP({ ...p, pushEnabled: on });
    if (!on || !push?.enabled) return;
    try {
      // Pede permissão apenas quando o estudante ativa a opção (contexto apropriado).
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setP({ ...p, pushEnabled: false }); return; }
      const reg = await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(push.publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await api('/api/push/subscriptions', { method: 'POST', body: sub.toJSON() });
    } catch { setP({ ...p, pushEnabled: false }); }
  };
  const tog = (k: string, label: string) => <label className="check"><input type="checkbox" checked={!!p[k]} onChange={(e) => setP({ ...p, [k]: e.target.checked })} />{label}</label>;
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      {error && <div className="alert error">{error}</div>}
      <div className="field"><label htmlFor="uil">{t('prefs.uiLang')}</label><select id="uil" value={p.uiLocale} onChange={(e) => setP({ ...p, uiLocale: e.target.value })}><option value="pt-BR">Português (Brasil)</option><option value="en">English</option></select></div>
      <div className="field"><label htmlFor="tz">{t('prefs.timezone')}</label><select id="tz" value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z}</option>)}</select></div>
      {tog('reducedMotion', t('prefs.reducedMotion'))}
      <h2>{t('prefs.reminders')}</h2>
      {tog('notifStudy', t('prefs.study'))}{tog('notifStreak', t('prefs.streak'))}{tog('notifReviews', t('prefs.reviews'))}{tog('notifNewContent', t('prefs.newContent'))}
      <div className="grid cols-3">
        <div className="field"><label htmlFor="rt">{t('prefs.reminderTime')}</label><input id="rt" type="time" value={p.reminderTime} onChange={(e) => setP({ ...p, reminderTime: e.target.value })} /></div>
        <div className="field"><label htmlFor="qs">{t('prefs.quiet')} ({t('prefs.from')})</label><input id="qs" type="time" value={p.quietStart} onChange={(e) => setP({ ...p, quietStart: e.target.value })} /></div>
        <div className="field"><label htmlFor="qe">{t('prefs.quiet')} ({t('prefs.to')})</label><input id="qe" type="time" value={p.quietEnd} onChange={(e) => setP({ ...p, quietEnd: e.target.value })} /></div>
      </div>
      <label className="check"><input type="checkbox" checked={p.pushEnabled} disabled={!push?.enabled} onChange={(e) => enablePush(e.target.checked)} />{t('prefs.push')}</label>
      {push && !push.enabled && <p className="small muted">{t('prefs.pushUnavailable')}</p>}
      {tog('emailEnabled', t('prefs.email'))}
      <button className="btn" onClick={save}>{saved ? t('common.saved') : t('common.save')}</button>
    </div>
  );
}

function Privacy() {
  const { t } = useI18n();
  const { me, logout } = useAuth();
  const errText = useErrorText();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const reauth = async () => { await api('/api/auth/reauth', { method: 'POST', body: { password } }); };
  const doExport = async () => {
    setMsg('');
    try {
      if (me?.hasPassword) await reauth();
      const data = await api('/api/me/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'codeck-dados.json'; a.click();
    } catch (e) { setMsg(errText(e)); }
  };
  const doDelete = async () => {
    setMsg('');
    try {
      if (me?.hasPassword) await reauth();
      await api('/api/me/delete', { method: 'POST', body: { confirmation: confirm } });
      await logout();
      location.assign('/');
    } catch (e) { setMsg(errText(e)); }
  };
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      {msg && <div className="alert error" role="alert">{msg}</div>}
      {me?.hasPassword ? <div className="field"><label htmlFor="rp">{t('privacy.reauth')}</label><input id="rp" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div> : <p className="small">{t('privacy.googleReauth')}</p>}
      <div className="card"><h2>{t('privacy.export')}</h2><p className="small">{t('privacy.exportText')}</p><button className="btn secondary" onClick={doExport}>{t('privacy.export')}</button></div>
      <div className="card"><h2>{t('privacy.delete')}</h2><p className="small">{t('privacy.deleteText')}</p>
        <div className="field"><label htmlFor="cw">{t('privacy.confirmWord')}</label><input id="cw" type="text" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
        <button className="btn danger" disabled={confirm !== 'EXCLUIR' && confirm !== 'DELETE'} onClick={doDelete}>{t('privacy.delete')}</button>
      </div>
      <p className="small"><Link to="/legal">{t('legal.title')}</Link></p>
    </div>
  );
}

function Sessions() {
  const { t, lang } = useI18n();
  const [list, setList] = useState<any[] | null>(null);
  const load = () => api('/api/auth/sessions').then(setList);
  useEffect(() => { load(); }, []);
  if (!list) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="card">
      <ul style={{ paddingLeft: 18 }}>{list.map((s) => (
        <li key={s.id} className="small" style={{ marginBottom: 8 }}>
          {s.userAgent?.slice(0, 80) || '—'} · {new Date(s.lastSeenAt).toLocaleString(lang)} {s.current ? <span className="badge ok">{t('sessions.current')}</span> : <button className="btn small ghost" onClick={async () => { await api(`/api/auth/sessions/${s.id}`, { method: 'DELETE' }); load(); }}>{t('sessions.revoke')}</button>}
        </li>
      ))}</ul>
      <button className="btn secondary small" onClick={async () => { await api('/api/auth/sessions/revoke-others', { method: 'POST' }); load(); }}>{t('sessions.revokeOthers')}</button>
    </div>
  );
}
