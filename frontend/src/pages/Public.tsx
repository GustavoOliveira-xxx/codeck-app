import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { pick } from '../lib/loc';
import { Zolack } from '../components/Zolack';

export function PublicCertificate() {
  const { code } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [input, setInput] = useState(code || '');
  const [c, setC] = useState<any>(null);
  const [notFound, setNotFound] = useState(false);
  useEffect(() => { if (code) api(`/api/public/certificates/${encodeURIComponent(code)}`).then(setC).catch(() => setNotFound(true)); }, [code]);
  const go = (e: FormEvent) => { e.preventDefault(); setC(null); setNotFound(false); nav(`/verificar/${input.trim().toUpperCase()}`); };
  return (
    <div className="card" style={{ maxWidth: 620, margin: '0 auto' }}>
      <h1>{t('cert.title')}</h1>
      <form onSubmit={go} className="row"><label className="sr-only" htmlFor="cc">Código</label><input id="cc" type="text" placeholder="CK-XXXX-XXXX-XXXX" value={input} onChange={(e) => setInput(e.target.value)} style={{ flex: 1 }} /><button className="btn">OK</button></form>
      {notFound && <div className="alert error" role="alert" style={{ marginTop: 12 }}>{t('cert.notFound')}</div>}
      {c && (
        <div style={{ marginTop: 16 }} role="status">
          <p className={`alert ${c.valid ? 'success' : 'error'}`}>{c.valid ? '✓ ' + t('cert.valid') : t('cert.invalid')}</p>
          <dl>
            {c.studentName && (<><dt>{t('cert.student')}</dt><dd>{c.studentName}</dd></>)}
            <dt>{t('cert.course')}</dt><dd>{pick(c.courseTitle, lang) || c.courseId}</dd>
            <dt>{t('cert.version')}</dt><dd>{c.courseVersion}</dd>
            <dt>{t('cert.issued')}</dt><dd>{new Date(c.issuedAt).toLocaleDateString(lang)}</dd>
            {c.score != null && (<><dt>{t('cert.score')}</dt><dd>{Math.round(c.score * 100)}%</dd></>)}
            <dt>ID</dt><dd><code>{c.code}</code></dd>
          </dl>
          <p className="small muted">{t('cert.nature')}</p>
        </div>
      )}
    </div>
  );
}

export function PublicShare() {
  const { id } = useParams();
  const { t } = useI18n();
  const [s, setS] = useState<any>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api(`/api/public/shares/${id}`).then(setS).catch(() => setMissing(true)); }, [id]);
  if (missing) return <div className="card"><p>{t('share.notFound')}</p></div>;
  if (!s) return <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="card celebrate" style={{ maxWidth: 620, margin: '0 auto' }}>
      <Zolack move="celebrate" size={140} />
      <h1>{t('share.title')}</h1>
      <img src={`/api/public/shares/${id}/card.svg`} alt={s.kind === 'achievement' ? t(`ach.${s.ref}` as any) : s.ref} style={{ width: '100%', borderRadius: 16 }} />
      <p><strong>{s.kind === 'achievement' ? t(`ach.${s.ref}` as any) : s.ref}</strong>{s.name ? ` · ${s.name}` : ''}</p>
    </div>
  );
}

export function Legal() {
  const { t, lang } = useI18n();
  return (
    <article className="card" style={{ maxWidth: 760, margin: '0 auto' }}>
      <h1>{t('legal.title')}</h1>
      <div className="alert warn">{t('legal.draft')}</div>
      {lang === 'en' ? (<>
        <h2>What we collect</h2><p>Email, display name, password hash (or Google identity), age group and guardian authorization when under 18, preferences, study progress, attempts, XP, streak, achievements and certificates. No advertising tracking.</p>
        <h2>Why</h2><p>To run your account, save your progress, recommend activities and send reminders you turned on.</p>
        <h2>Visibility</h2><p>Profile, history, progress and preferences are private. Only items you choose to share (revocable links) and the minimum certificate verification fields are public.</p>
        <h2>Your rights</h2><p>Export your data and delete your account in Profile → Privacy. Deletion removes progress, achievements, certificates and shared links and ends all sessions.</p>
        <h2>Demo store</h2><p>The store is a simulation with fictional products and test payments. It never charges and never changes access to the free courses.</p>
      </>) : (<>
        <h2>O que coletamos</h2><p>E-mail, nome de exibição, hash da senha (ou identidade Google), faixa etária e autorização do responsável quando menor de 18 anos, preferências, progresso, tentativas, XP, ofensiva, conquistas e certificados. Sem rastreamento publicitário.</p>
        <h2>Para quê</h2><p>Manter sua conta, salvar seu progresso, recomendar atividades e enviar os lembretes que você ativar.</p>
        <h2>Visibilidade</h2><p>Perfil, histórico, progresso e preferências são privados. São públicos apenas os itens que você compartilhar (links revogáveis) e os campos mínimos de verificação de certificados.</p>
        <h2>Seus direitos</h2><p>Exporte seus dados e exclua sua conta em Perfil → Privacidade. A exclusão remove progresso, conquistas, certificados e links compartilhados e encerra todas as sessões.</p>
        <h2>Loja demonstrativa</h2><p>A loja é uma simulação com produtos fictícios e pagamentos de teste. Nunca cobra e não altera o acesso aos cursos gratuitos.</p>
      </>)}
    </article>
  );
}

export function DevOutbox() {
  const [msgs, setMsgs] = useState<any[] | null>(null);
  useEffect(() => { api('/api/dev/outbox').then(setMsgs).catch(() => setMsgs([])); }, []);
  const linkify = (body: string) => body.split(/(https?:\/\/\S+)/).map((p, i) => (/^https?:\/\//.test(p) ? <a key={i} href={p.replace(/^https?:\/\/[^/]+/, '')}>{p}</a> : p));
  return (
    <div className="card">
      <h1>Caixa de saída (desenvolvimento)</h1>
      <p className="small muted">Disponível só com o adaptador de e-mail local.</p>
      {msgs?.map((m, i) => <div key={i} className="card"><strong>{m.subject}</strong> · <span className="small">{m.to}</span><pre style={{ whiteSpace: 'pre-wrap' }}>{linkify(m.body)}</pre></div>)}
    </div>
  );
}
