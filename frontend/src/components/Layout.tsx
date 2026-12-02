import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useI18n, type Lang } from '../i18n';
import { hasRole, useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { flush, subscribeSync, type SyncState } from '../lib/sync';
import { AppBackground, useAppTheme } from '../theme/AppTheme';
import { Icon, type IconName } from './Icon';

function SyncBar() {
  const { t } = useI18n();
  const [s, setS] = useState<SyncState | null>(null);
  useEffect(() => subscribeSync(setS), []);
  if (!s) return null;
  if (!s.online) return <div className="syncbar" role="status"><Icon name="offline" size={18} /> {t('sync.offline')}{s.pending > 0 && <> · {t('sync.pending', { n: s.pending })}</>}</div>;
  if (s.status === 'syncing') return <div className="syncbar" role="status"><Icon name="sync" size={18} /> {t('sync.syncing')}</div>;
  if (s.pending > 0) return <div className="syncbar" role="status">{s.status === 'failed' ? t('sync.failed') : t('sync.pending', { n: s.pending })} <button className="btn small ghost" onClick={() => flush()}>{t('sync.now')}</button></div>;
  return null;
}

function Notifications() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ items: any[]; unread: number } | null>(null);
  useEffect(() => { api('/api/notifications/check', { method: 'POST' }).then(setData).catch(() => {}); }, []);
  const text = (n: any) => t(`notif.${n.kind}` as any, n.params || {});
  return (
    <div style={{ position: 'relative' }}>
      <button type="button" className="topbar-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${t('notif.title')}${data?.unread ? ` (${data.unread})` : ''}`}>
        <Icon name="bell" size={20} />{data?.unread ? <span className="chip-stat" style={{ marginLeft: 4 }}>{data.unread}</span> : null}
      </button>
      {open && (
        <div className="card" style={{ position: 'absolute', right: 0, top: 46, width: 300, maxWidth: '85vw', color: 'var(--text)', zIndex: 40 }} role="dialog" aria-label={t('notif.title')}>
          <h2 style={{ fontSize: '1rem' }}>{t('notif.title')}</h2>
          {!data?.items.length && <p className="muted small">{t('notif.empty')}</p>}
          <ul style={{ paddingLeft: 18 }}>{data?.items.map((n) => <li key={n.id} className="small" style={{ fontWeight: n.read_at ? 400 : 700 }}>{text(n)}</li>)}</ul>
          {!!data?.unread && <button className="btn small secondary" onClick={async () => { await api('/api/notifications/read-all', { method: 'POST' }); setData(await api('/api/notifications')); }}>{t('notif.markRead')}</button>}
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const { me } = useAuth();
  const loc = useLocation();
  const reduced = useAppTheme(me?.preferences?.reducedMotion);
  const authed = !!me?.authenticated;
  const nav: { to: string; icon: IconName; label: string }[] = [
    { to: '/aprender', icon: 'learn', label: t('nav.learn') },
    { to: '/praticar', icon: 'practice', label: t('nav.practice') },
    { to: '/laboratorio', icon: 'lab', label: t('nav.lab') },
    { to: '/perfil', icon: 'profile', label: t('nav.profile') },
  ];
  const extra: { to: string; icon: IconName; label: string }[] = [
    ...(hasRole(me, 'EDITOR', 'ADMIN') ? [{ to: '/admin', icon: 'wrench' as IconName, label: t('nav.admin') }] : []),
    ...(hasRole(me, 'COMMERCE_OPERATOR', 'ADMIN') ? [{ to: '/demo/painel', icon: 'list' as IconName, label: t('demo.admin') }] : []),
  ];
  const inDemo = loc.pathname.startsWith('/demo');
  return (
    <div className="app">
      <AppBackground reduced={reduced} />
      <a href="#conteudo" className="skip-link">{t('nav.skip')}</a>
      <header className="topbar">
        <Link to={authed ? '/aprender' : '/'} className="brand" aria-label="CodeCK caderno">
          {/* Marca estática aprovada (CodeCK Arena): cabeça mecânica e nome em Barlow Condensed, sem animação. */}
          <img src="/brand/codeck-arena.svg" alt="" width="300" height="120" /><em aria-hidden="true">caderno</em>
        </Link>
        <span className="spacer" />
        <label className="sr-only" htmlFor="lang-select">{t('lang.switch')}</label>
        <select id="lang-select" value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t('lang.switch')}>
          <option value="pt-BR">PT-BR</option>
          <option value="en">EN</option>
        </select>
        {authed && <Notifications />}
      </header>
      {inDemo && <div className="demo-banner" role="note">{t('demo.banner')}</div>}
      <SyncBar />
      <div className="main-wrap">
        {authed && (
          <nav className="sidenav" aria-label={t('nav.main')}>
            {[...nav, ...extra, { to: '/demo', icon: 'cart' as IconName, label: t('nav.demo') }].map((n) => <NavLink key={n.to} to={n.to}><Icon name={n.icon} size={20} />{n.label}</NavLink>)}
          </nav>
        )}
        <main id="conteudo" tabIndex={-1}><div className="scr" key={loc.pathname}>{children}</div></main>
      </div>
      <footer className="footer">
        <Link to="/legal">{t('footer.terms')} · {t('footer.privacy')}</Link>
        <Link to="/verificar">{t('footer.verify')}</Link>
        <a href="/swagger-ui.html">{t('footer.api')}</a>
        <div>© Conscious Knowledge · CodeCK</div>
      </footer>
      {authed && (
        <nav className="bottomnav" aria-label={t('nav.main')}>
          {nav.map((n) => <NavLink key={n.to} to={n.to}><Icon name={n.icon} size={22} />{n.label}</NavLink>)}
        </nav>
      )}
    </div>
  );
}
