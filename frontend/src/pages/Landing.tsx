import { Link, Navigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/auth';
import { Zolack } from '../components/Zolack';

export function Landing() {
  const { t } = useI18n();
  const { me, loading } = useAuth();
  if (!loading && me?.authenticated) return <Navigate to="/aprender" replace />;
  return (
    <div className="stack">
      <section className="card hero">
        <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ flex: '1 1 300px' }}>
            <img src="/logo-320.png" alt="CodeCK" width="180" height="187" style={{ width: 180, height: 'auto' }} />
            <h1 style={{ marginTop: 8 }}>{t('app.tagline')}</h1>
            <p>{t('app.free')}</p>
            <div className="row">
              <Link className="btn gold" to="/cadastro">{t('landing.cta')}</Link>
              <Link className="btn secondary" to="/entrar">{t('landing.login')}</Link>
            </div>
            <p style={{ marginTop: 12 }}><Link to="/aulas/html-estrutura">{t('landing.try')} →</Link></p>
          </div>
          <Zolack move="wave" size={200} persistent />
        </div>
      </section>
      <section className="grid cols-2">
        {(['landing.p1', 'landing.p2', 'landing.p3', 'landing.p4'] as const).map((k) => <div key={k} className="card"><strong>{t(k)}</strong></div>)}
      </section>
      <p><Link className="btn secondary" to="/catalogo">{t('landing.catalog')}</Link></p>
    </div>
  );
}
