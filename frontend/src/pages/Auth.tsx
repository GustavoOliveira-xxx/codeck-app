import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api, ApiError } from '../lib/api';
import { useAuth, type Me } from '../lib/auth';
import { timezone } from '../lib/ids';
import { Zolack } from '../components/Zolack';

export function useErrorText() {
  const { t } = useI18n();
  return (e: unknown) => {
    if (e instanceof ApiError) {
      const k = `err.${e.code}`;
      const tr = t(k as any);
      return tr !== k ? tr : e.message || t('common.error');
    }
    return t('common.error');
  };
}

function nextPath(me: Me, back?: string | null) {
  if (me.consentRequired) return '/consentimento';
  if (!me.onboarded) return '/boas-vindas';
  return back && back.startsWith('/') ? back : '/aprender';
}

function GoogleButton() {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { api<{ google: boolean }>('/api/auth/config').then((c) => setEnabled(c.google)).catch(() => {}); }, []);
  if (!enabled) return null;
  return (<><a className="btn ghost block" href="/api/auth/google/start">G · {t('auth.google')}</a><p className="muted small" style={{ textAlign: 'center' }}>{t('auth.or')}</p></>);
}

export function Login() {
  const { t } = useI18n();
  const { setMe } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const errText = useErrorText();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(params.get('erro') ? t(`err.${params.get('erro')}` as any) : '');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const me = await api<Me>('/api/auth/login', { method: 'POST', body: { email, password } });
      setMe(me);
      nav(nextPath(me, params.get('voltar')), { replace: true });
    } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  };
  return (
    <div className="card" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1>{t('auth.login')}</h1>
      <GoogleButton />
      <form onSubmit={submit} noValidate>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="field"><label htmlFor="email">{t('auth.email')}</label><input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="password">{t('auth.password')}</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn block" disabled={busy}>{busy ? t('common.loading') : t('auth.login')}</button>
      </form>
      <p style={{ marginTop: 12 }}><Link to="/esqueci-senha">{t('auth.forgot')}</Link></p>
      <p>{t('auth.noAccount')} <Link to="/cadastro">{t('auth.register')}</Link></p>
    </div>
  );
}

function ConsentFields({ terms, setTerms, age, setAge, guardian, setGuardian }: any) {
  const { t } = useI18n();
  return (
    <>
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend style={{ fontWeight: 600 }}>{t('auth.age')}</legend>
        <label className="check"><input type="radio" name="age" checked={age === 'adult'} onChange={() => setAge('adult')} />{t('auth.adult')}</label>
        <label className="check"><input type="radio" name="age" checked={age === 'minor'} onChange={() => setAge('minor')} />{t('auth.minor')}</label>
        {age === 'minor' && <label className="check"><input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} />{t('auth.guardian')}</label>}
      </fieldset>
      <label className="check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span>{t('auth.terms')} (<Link to="/legal" target="_blank">{t('footer.terms')}</Link>)</span></label>
      <p className="small muted">{t('auth.privacyNote')}</p>
    </>
  );
}

export function Register() {
  const { t, lang } = useI18n();
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const errText = useErrorText();
  const [f, setF] = useState({ email: '', password: '', displayName: '' });
  const [terms, setTerms] = useState(false);
  const [age, setAge] = useState('');
  const [guardian, setGuardian] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r: any = await api('/api/auth/register', { method: 'POST', body: { ...f, locale: lang, timezone: timezone(), acceptTerms: terms, ageGroup: age, guardianConsent: guardian } });
      if (r?.status === 'can_login') {
        // Hospedagem sem provedor de e-mail: a conta já está ativa, então entra direto.
        await api('/api/auth/login', { method: 'POST', body: { email: f.email, password: f.password } });
        await refresh();
        navigate('/aprender', { replace: true });
        return;
      }
      setDone(true);
    } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  };
  if (done) return (
    <div className="card celebrate" style={{ maxWidth: 520, margin: '0 auto' }}>
      <Zolack move="heart" size={140} />
      <h1>{t('auth.checkEmail')}</h1>
      <p>{t('auth.checkEmailText')}</p>
      {location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? <p><Link to="/dev/caixa-de-saida">{t('auth.devOutbox')}</Link></p> : null}
    </div>
  );
  return (
    <div className="card" style={{ maxWidth: 520, margin: '0 auto' }}>
      <h1>{t('auth.register')}</h1>
      <GoogleButton />
      <form onSubmit={submit} noValidate>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="field"><label htmlFor="name">{t('auth.name')}</label><input id="name" type="text" autoComplete="nickname" maxLength={80} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></div>
        <div className="field"><label htmlFor="remail">{t('auth.email')}</label><input id="remail" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="field"><label htmlFor="rpass">{t('auth.password')}</label><input id="rpass" type="password" autoComplete="new-password" aria-describedby="pass-hint" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><p id="pass-hint" className="small muted">{t('auth.passwordHint')}</p></div>
        <ConsentFields {...{ terms, setTerms, age, setAge, guardian, setGuardian }} />
        <button className="btn block" disabled={busy}>{busy ? t('common.loading') : t('auth.register')}</button>
      </form>
      <p style={{ marginTop: 12 }}>{t('auth.hasAccount')} <Link to="/entrar">{t('auth.login')}</Link></p>
    </div>
  );
}

export function VerifyEmail() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const { setMe } = useAuth();
  const nav = useNavigate();
  const errText = useErrorText();
  const [error, setError] = useState('');
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    api<Me>('/api/auth/verify-email', { method: 'POST', body: { token: params.get('token') } })
      .then((me) => { setMe(me); setTimeout(() => nav(nextPath(me), { replace: true }), 900); })
      .catch((e) => setError(errText(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="card celebrate" style={{ maxWidth: 480, margin: '0 auto' }}>
      {error ? <div className="alert error" role="alert">{error}</div> : <><Zolack move="wave" size={140} /><p role="status">{t('auth.verifying')}</p></>}
      {error && <Link to="/entrar">{t('auth.login')}</Link>}
    </div>
  );
}

export function ForgotPassword() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try { await api('/api/auth/forgot-password', { method: 'POST', body: { email } }); setDone(true); } catch (err) { setError(errText(err)); }
  };
  return (
    <div className="card" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1>{t('auth.forgotTitle')}</h1>
      {done ? <div className="alert success" role="status">{t('auth.checkEmailText')}</div> : (
        <form onSubmit={submit}>
          <p>{t('auth.forgotText')}</p>
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="field"><label htmlFor="femail">{t('auth.email')}</label><input id="femail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <button className="btn block">{t('auth.send')}</button>
        </form>
      )}
    </div>
  );
}

export function ResetPassword() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const errText = useErrorText();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('');
    try { await api('/api/auth/reset-password', { method: 'POST', body: { token: params.get('token'), password } }); setDone(true); } catch (err) { setError(errText(err)); }
  };
  return (
    <div className="card" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1>{t('auth.resetTitle')}</h1>
      {done ? <><div className="alert success" role="status">{t('auth.resetDone')}</div><Link className="btn" to="/entrar">{t('auth.login')}</Link></> : (
        <form onSubmit={submit}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="field"><label htmlFor="npass">{t('auth.password')}</label><input id="npass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /><p className="small muted">{t('auth.passwordHint')}</p></div>
          <button className="btn block">{t('common.save')}</button>
        </form>
      )}
    </div>
  );
}

export function Consent() {
  const { t } = useI18n();
  const { setMe } = useAuth();
  const nav = useNavigate();
  const errText = useErrorText();
  const [terms, setTerms] = useState(false);
  const [age, setAge] = useState('');
  const [guardian, setGuardian] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try { const me = await api<Me>('/api/me/consent', { method: 'POST', body: { acceptTerms: terms, ageGroup: age, guardianConsent: guardian } }); setMe(me); nav(nextPath(me), { replace: true }); }
    catch (err) { setError(errText(err)); }
  };
  return (
    <div className="card" style={{ maxWidth: 520, margin: '0 auto' }}>
      <h1>{t('auth.consentTitle')}</h1>
      <p>{t('auth.consentText')}</p>
      <form onSubmit={submit}>
        {error && <div className="alert error" role="alert">{error}</div>}
        <ConsentFields {...{ terms, setTerms, age, setAge, guardian, setGuardian }} />
        <button className="btn block">{t('common.continue')}</button>
      </form>
    </div>
  );
}
