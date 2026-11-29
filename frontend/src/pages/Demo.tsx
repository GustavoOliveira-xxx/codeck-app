import { useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { hasRole, useAuth } from '../lib/auth';
import { useErrorText } from './Auth';

const money = (c: number, lang: string) => (c / 100).toLocaleString(lang, { style: 'currency', currency: 'BRL' });
type Line = { productId: string; quantity: number };

function Store() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const nav = useNavigate();
  const errText = useErrorText();
  const [data, setData] = useState<any>(null);
  const [cart, setCart] = useState<Line[]>(() => { try { return JSON.parse(sessionStorage.getItem('codeck.demo.cart') || '[]'); } catch { return []; } });
  const [coupon, setCoupon] = useState('');
  const [quote, setQuote] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/api/demo/products').then(setData); }, []);
  useEffect(() => {
    try { sessionStorage.setItem('codeck.demo.cart', JSON.stringify(cart)); } catch { /* ignora */ }
    if (cart.length) api('/api/demo/quote', { method: 'POST', body: { items: cart, coupon } }).then(setQuote).catch(() => setQuote(null)); else setQuote(null);
  }, [cart]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (id: string) => setCart((c) => { const f = c.find((x) => x.productId === id); return f ? c.map((x) => (x.productId === id ? { ...x, quantity: Math.min(10, x.quantity + 1) } : x)) : [...c, { productId: id, quantity: 1 }]; });
  const apply = async () => setQuote(await api('/api/demo/quote', { method: 'POST', body: { items: cart, coupon } }));
  const checkout = async () => {
    setError('');
    try {
      const r = await api('/api/demo/orders', { method: 'POST', body: { items: cart, coupon: quote?.coupon || null } });
      setCart([]);
      if (r.provider === 'local') nav(`/demo/checkout-teste/${r.sessionId}`); else location.assign(r.checkoutUrl);
    } catch (e) { setError(errText(e)); }
  };
  if (!data) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}><h1>{t('demo.store')}</h1><span className="row">{me?.authenticated && <Link to="/demo/pedidos">{t('demo.orders')}</Link>}{hasRole(me, 'COMMERCE_OPERATOR', 'ADMIN') && <Link to="/demo/painel">{t('demo.admin')}</Link>}</span></div>
      <p className="alert">{t('demo.instructions')} <span className="badge">{data.mode}</span></p>
      <div className="grid cols-2">
        {data.products.map((p: any) => (
          <div key={p.id} className="card">
            <h2>{lang === 'en' ? p.name_en : p.name_pt}</h2>
            <p className="small">{lang === 'en' ? p.description_en : p.description_pt}</p>
            <div className="row" style={{ justifyContent: 'space-between' }}><strong>{money(p.price_cents, lang)}</strong><button className="btn small" onClick={() => add(p.id)}>{t('demo.add')}</button></div>
          </div>
        ))}
      </div>
      <section className="card" aria-labelledby="cart">
        <h2 id="cart">{t('demo.cart')}</h2>
        {!cart.length && <p className="muted">{t('demo.empty')}</p>}
        {quote && (<>
          <ul>{quote.items.map((i: any) => <li key={i.id}>{i.quantity}× {lang === 'en' ? i.name_en : i.name_pt}: {money(i.lineCents, lang)} <button className="btn small ghost" onClick={() => setCart(cart.filter((c) => c.productId !== i.id))}>✕</button></li>)}</ul>
          <div className="row"><label className="sr-only" htmlFor="coupon">{t('demo.coupon')}</label><input id="coupon" type="text" placeholder={t('demo.coupon')} value={coupon} onChange={(e) => setCoupon(e.target.value)} style={{ maxWidth: 200 }} /><button className="btn small secondary" onClick={apply}>{t('demo.apply')}</button>{quote.couponError && <span className="badge">{quote.couponError}</span>}</div>
          <p>{t('demo.subtotal')}: {money(quote.subtotalCents, lang)} · {t('demo.discount')}: {money(quote.discountCents, lang)} · <strong>{t('demo.total')}: {money(quote.totalCents, lang)}</strong></p>
          {error && <div className="alert error">{error}</div>}
          {me?.authenticated ? <button className="btn gold" onClick={checkout}>{t('demo.checkout')}</button> : <Link className="btn" to="/entrar?voltar=/demo">{t('auth.login')}</Link>}
        </>)}
      </section>
    </div>
  );
}

function TestCheckout() {
  const { sessionId } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const errText = useErrorText();
  const [s, setS] = useState<any>(null);
  const [card, setCard] = useState('4242 4242 4242 4242');
  const [error, setError] = useState('');
  useEffect(() => { api(`/api/demo/test-checkout/${sessionId}`).then(setS).catch((e) => setError(errText(e))); }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = async (cancel = false) => {
    try {
      const o = await api(`/api/demo/test-checkout/${sessionId}/${cancel ? 'cancel' : 'pay'}`, { method: 'POST', body: cancel ? undefined : { card } });
      nav(`/demo/pedidos/${o.id}`);
    } catch (e) { setError(errText(e)); }
  };
  return (
    <div className="card" style={{ maxWidth: 480, margin: '0 auto' }}>
      <h1>{t('demo.testCheckout')}</h1>
      {error && <div className="alert error">{error}</div>}
      {s && (<>
        <p className="kpi">{money(s.totalCents, lang)}</p>
        <p className="small muted">{t('demo.cards')}</p>
        <div className="field"><label htmlFor="card">{t('demo.card')}</label><input id="card" type="text" inputMode="numeric" autoComplete="off" value={card} onChange={(e) => setCard(e.target.value)} /></div>
        <div className="row"><button className="btn gold" onClick={() => pay(false)}>{t('demo.pay')}</button><button className="btn ghost" onClick={() => pay(true)}>{t('demo.cancelPay')}</button></div>
      </>)}
    </div>
  );
}

function Orders() {
  const { t, lang } = useI18n();
  const [list, setList] = useState<any[] | null>(null);
  useEffect(() => { api('/api/demo/orders').then(setList); }, []);
  if (!list) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="card table-wrap">
      <h1>{t('demo.orders')}</h1>
      <table><thead><tr><th>{t('demo.order')}</th><th>{t('demo.status')}</th><th>{t('demo.total')}</th></tr></thead>
        <tbody>{list.map((o) => <tr key={o.id}><td><Link to={`/demo/pedidos/${o.id}`}>{o.id.slice(0, 8)}</Link></td><td>{o.status}</td><td>{money(o.total_cents, lang)}</td></tr>)}</tbody></table>
    </div>
  );
}

function OrderPage({ operator = false }: { operator?: boolean }) {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const errText = useErrorText();
  const [o, setO] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => api(operator ? `/api/demo/admin/orders/${id}` : `/api/demo/orders/${id}`).then(setO).catch((e) => setError(errText(e)));
  useEffect(() => { load(); const h = setInterval(load, 4000); return () => clearInterval(h); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (path: string, body?: any) => {
    try {
      const r = await api(path, { method: 'POST', body });
      // Resposta de checkout traz sessionId; as demais devolvem o pedido atualizado.
      if (r.sessionId && r.provider === 'local') nav(`/demo/checkout-teste/${r.sessionId}`);
      else if (r.sessionId && r.checkoutUrl) location.assign(r.checkoutUrl);
      else setO(r);
    } catch (e) { setError(errText(e)); }
  };
  if (!o) return error ? <div className="alert error">{error}</div> : <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="card">
      <h1>{t('demo.order')} {o.id.slice(0, 8)}</h1>
      <p><strong>{t('demo.status')}:</strong> <span className="badge brand" role="status">{o.status}</span></p>
      {error && <div className="alert error">{error}</div>}
      <ul>{o.items.map((i: any) => <li key={i.product_id}>{i.quantity}× {lang === 'en' ? i.name_en : i.name_pt} · {money(i.unit_cents, lang)}</li>)}</ul>
      <p>{t('demo.subtotal')}: {money(o.subtotal_cents, lang)} · {t('demo.discount')}: {money(o.discount_cents, lang)} · <strong>{t('demo.total')}: {money(o.total_cents, lang)}</strong></p>
      <h2>Pagamentos</h2>
      <ul className="small">{o.payments.map((p: any) => <li key={p.id}>{p.provider} · {p.status} · {money(p.amount_cents, lang)}{p.refunded_cents ? ` · reembolsado ${money(p.refunded_cents, lang)}` : ''}{p.failure_reason ? ` · ${p.failure_reason}` : ''}</li>)}</ul>
      {o.enrollments.length > 0 && <p className="small">{t('demo.enrollment')}: {o.enrollments.map((e: any) => e.status).join(', ')}</p>}
      <div className="row">
        {!operator && ['FAILED', 'CANCELED'].includes(o.status) && <button className="btn" onClick={() => act(`/api/demo/orders/${o.id}/checkout`)}>{t('demo.retry')}</button>}
        {!operator && ['PENDING_PAYMENT', 'FAILED', 'CREATED'].includes(o.status) && <button className="btn ghost" onClick={() => act(`/api/demo/orders/${o.id}/cancel`)}>{t('demo.cancel')}</button>}
        {operator && ['PAID', 'PARTIALLY_REFUNDED'].includes(o.status) && <button className="btn danger" onClick={() => act(`/api/demo/admin/orders/${o.id}/refund`, {})}>{t('demo.refund')}</button>}
      </div>
    </div>
  );
}

function Panel() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api('/api/demo/admin').then(setD).catch(() => setD({ forbidden: true })); }, []);
  if (!hasRole(me, 'COMMERCE_OPERATOR', 'ADMIN') || d?.forbidden) return <div className="alert error">403</div>;
  if (!d) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="stack">
      <h1>{t('demo.admin')} <span className="badge">{d.mode}</span></h1>
      <div className="grid cols-4">{d.totals.map((x: any) => <div key={x.status} className="card"><div className="small muted">{x.status}</div><div className="kpi">{x.orders}</div><div className="small">{money(x.cents, lang)}</div></div>)}</div>
      <div className="card table-wrap"><h2>Pedidos</h2><table><thead><tr><th>ID</th><th>Cliente</th><th>{t('demo.status')}</th><th>{t('demo.total')}</th></tr></thead>
        <tbody>{d.orders.map((o: any) => <tr key={o.id}><td><Link to={`/demo/painel/pedidos/${o.id}`}>{o.id.slice(0, 8)}</Link></td><td>{o.customer}</td><td>{o.status}</td><td>{money(o.total_cents, lang)}</td></tr>)}</tbody></table></div>
      <div className="card table-wrap"><h2>Webhooks</h2><table><thead><tr><th>Evento</th><th>Tipo</th><th>Resultado</th></tr></thead>
        <tbody>{d.webhooks.map((w: any) => <tr key={w.event_id}><td><code>{w.event_id.slice(0, 18)}</code></td><td>{w.event_type}</td><td>{w.result}</td></tr>)}</tbody></table></div>
      <div className="card table-wrap"><h2>Reembolsos</h2><table><tbody>{d.refunds.map((r: any) => <tr key={r.id}><td>{r.payment_id.slice(0, 8)}</td><td>{money(r.amount_cents, lang)}</td><td>{r.status}</td></tr>)}</tbody></table></div>
    </div>
  );
}

export function Demo() {
  return (
    <Routes>
      <Route index element={<Store />} />
      <Route path="checkout-teste/:sessionId" element={<TestCheckout />} />
      <Route path="pedidos" element={<Orders />} />
      <Route path="pedidos/:id" element={<OrderPage />} />
      <Route path="painel" element={<Panel />} />
      <Route path="painel/pedidos/:id" element={<OrderPage operator />} />
    </Routes>
  );
}
