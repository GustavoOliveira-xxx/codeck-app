import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { hasRole, useAuth } from '../lib/auth';
import { pick } from '../lib/loc';
import { useErrorText } from './Auth';
import { ContentBlocks } from '../components/ContentBlocks';
import { ExerciseInput, ExercisePrompt, emptyAnswer } from '../components/ExerciseView';

export default function Admin() {
  const { t } = useI18n();
  const { me } = useAuth();
  const [tab, setTab] = useState<'content' | 'metrics' | 'users'>('content');
  return (
    <div>
      <h1>{t('nav.admin')}</h1>
      <div className="tabs" role="tablist">
        {(['content', 'metrics', ...(hasRole(me, 'ADMIN') ? ['users'] : [])] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k as any)}>{t(`admin.${k}` as any)}</button>)}
      </div>
      {tab === 'content' && <ContentAdmin />}
      {tab === 'metrics' && <Metrics />}
      {tab === 'users' && <Users />}
    </div>
  );
}

function ContentAdmin() {
  const { t } = useI18n();
  const { me } = useAuth();
  const errText = useErrorText();
  const [items, setItems] = useState<any[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ kind: string; text: string; details?: string[] } | null>(null);
  const [importText, setImportText] = useState('');
  const [editing, setEditing] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const isAdmin = hasRole(me, 'ADMIN');
  const loadItems = () => api('/api/admin/content').then(setItems);
  const loadVersions = (id: string) => api(`/api/admin/content/${id}/versions`).then(setVersions);
  useEffect(() => { loadItems(); }, []);
  useEffect(() => { if (sel) loadVersions(sel); setEditing(null); setPreview(null); }, [sel]);

  const run = async (fn: () => Promise<any>, ok?: string) => {
    setMsg(null);
    try { const r = await fn(); if (ok) setMsg({ kind: 'success', text: ok }); return r; }
    catch (e: any) { setMsg({ kind: 'error', text: errText(e), details: e.details }); }
  };
  const importDoc = async (doc: any) => {
    const r = await run(() => api('/api/admin/content/import', { method: 'POST', body: doc }), t('common.saved'));
    if (r) { await loadItems(); setSel(r.contentId); await loadVersions(r.contentId); }
  };
  const validate = async (v: number) => {
    const r = await run(() => api(`/api/admin/content/${sel}/versions/${v}/validate`, { method: 'POST' }));
    if (r) setMsg(r.errors.length ? { kind: 'error', text: t('admin.errors'), details: r.errors } : { kind: 'success', text: t('admin.valid') });
    loadVersions(sel!);
  };
  const newVersion = async () => {
    const pub = items.find((i) => i.id === sel)?.published_version || Math.max(...versions.map((v) => v.version));
    const doc = await api(`/api/admin/content/${sel}/versions/${pub}`);
    const maxV = Math.max(...versions.map((v) => v.version));
    setEditing({ ...doc, version: maxV + 1 });
  };

  return (
    <div className="stack">
      {msg && <div className={`alert ${msg.kind}`} role="status">{msg.text}{msg.details?.length ? <ul className="small">{msg.details.slice(0, 40).map((d, i) => <li key={i}><code>{d}</code></li>)}</ul> : null}</div>}
      {!isAdmin && <p className="small muted">{t('admin.onlyAdmin')}</p>}
      <div className="grid cols-3">
        <section className="card">
          <h2>{t('admin.content')}</h2>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {items.map((i) => (
              <li key={i.id}><button className={`btn small ${sel === i.id ? '' : 'ghost'}`} style={{ width: '100%', justifyContent: 'space-between', marginBottom: 6 }} onClick={() => setSel(i.id)}>
                <span>{i.id}</span><span className="small">{i.kind} · v{i.published_version ?? '-'} {i.status === 'ARCHIVED' ? '· arq.' : ''}</span>
              </button></li>
            ))}
          </ul>
        </section>
        <section className="card" style={{ gridColumn: 'span 2' }}>
          {sel ? (<>
            <h2>{sel} · {t('admin.versions')}</h2>
            <div className="table-wrap"><table><thead><tr><th>v</th><th>Status</th><th>Fonte</th><th></th></tr></thead><tbody>
              {versions.map((v) => (
                <tr key={v.version}><td>{v.version}</td><td><span className="badge">{v.status}</span>{v.errors?.length ? <span className="small"> ({v.errors.length} erros)</span> : null}</td><td className="small">{v.source}</td>
                  <td className="row" style={{ gap: 4 }}>
                    <button className="btn small ghost" onClick={() => validate(v.version)}>{t('admin.validate')}</button>
                    <button className="btn small ghost" onClick={async () => setPreview(await api(`/api/admin/content/${sel}/versions/${v.version}/preview`))}>{t('admin.preview')}</button>
                    <button className="btn small ghost" onClick={async () => setEditing(await api(`/api/admin/content/${sel}/versions/${v.version}`))}>{t('admin.editor')}</button>
                    {isAdmin && ['VALIDATED', 'DRAFT'].includes(v.status) && <button className="btn small" onClick={async () => { await run(() => api(`/api/admin/content/${sel}/versions/${v.version}/publish`, { method: 'POST' }), t('admin.publish') + ' ✓'); loadItems(); loadVersions(sel); }}>{t('admin.publish')}</button>}
                  </td></tr>
              ))}
            </tbody></table></div>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn small secondary" onClick={newVersion}>{t('admin.newVersion')}</button>
              {isAdmin && items.find((i) => i.id === sel)?.kind === 'COURSE' && (items.find((i) => i.id === sel)?.status === 'ARCHIVED'
                ? <button className="btn small ghost" onClick={async () => { await run(() => api(`/api/admin/content/${sel}/unarchive`, { method: 'POST' })); loadItems(); }}>{t('admin.unarchive')}</button>
                : <button className="btn small danger" onClick={async () => { if (confirm(t('admin.archive') + '?')) { await run(() => api(`/api/admin/content/${sel}/archive`, { method: 'POST' })); loadItems(); } }}>{t('admin.archive')}</button>)}
            </div>
          </>) : <p className="muted">←</p>}
        </section>
      </div>
      {editing && <Editor doc={editing} onChange={setEditing} onSave={() => importDoc(editing)} onClose={() => setEditing(null)} />}
      {preview && <Preview data={preview} onClose={() => setPreview(null)} />}
      <section className="card">
        <h2>{t('admin.import')}</h2>
        <p className="small muted">docs/AUTORIA.md · scripts/import-content.mjs</p>
        <input type="file" accept="application/json" aria-label={t('admin.import')} onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImportText(await f.text()); }} />
        <textarea value={importText} onChange={(e) => setImportText(e.target.value)} aria-label="JSON" placeholder='{"schemaVersion": 1, ...}' style={{ marginTop: 8 }} />
        <button className="btn" style={{ marginTop: 8 }} onClick={() => { try { importDoc(JSON.parse(importText)); } catch (e: any) { setMsg({ kind: 'error', text: 'JSON: ' + e.message }); } }}>{t('admin.saveDraft')}</button>
      </section>
    </div>
  );
}

const L = ['pt-BR', 'en'];

function LocField({ label, value, onChange, multiline }: { label: string; value: any; onChange: (v: any) => void; multiline?: boolean }) {
  const v = value && typeof value === 'object' ? value : { 'pt-BR': value || '' };
  return (
    <fieldset className="field" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
      <legend style={{ fontWeight: 600 }}>{label}</legend>
      {L.map((l) => (
        <div key={l}>
          <label className="small">{l}</label>
          {multiline ? <textarea value={v[l] || ''} onChange={(e) => onChange({ ...v, [l]: e.target.value })} style={{ fontFamily: 'inherit', minHeight: 80 }} />
            : <input type="text" value={v[l] || ''} onChange={(e) => onChange({ ...v, [l]: e.target.value })} />}
        </div>
      ))}
    </fieldset>
  );
}

const TEMPLATES: Record<string, any> = {
  multiple_choice: { type: 'multiple_choice', difficulty: 1, prompt: { 'pt-BR': '', en: '' }, options: [{ id: 'a', text: { 'pt-BR': '', en: '' } }, { id: 'b', text: { 'pt-BR': '', en: '' } }], answer: 'a', explanation: { 'pt-BR': '', en: '' } },
  true_false: { type: 'true_false', difficulty: 1, prompt: { 'pt-BR': '', en: '' }, answer: true, explanation: { 'pt-BR': '', en: '' } },
  output: { type: 'output', difficulty: 2, prompt: { 'pt-BR': '', en: '' }, code: '', language: 'java', accept: [''], explanation: { 'pt-BR': '', en: '' } },
};

/** Editor visual: estrutura em árvore, formulários para textos bilíngues e JSON por exercício para campos específicos. */
function Editor({ doc, onChange, onSave, onClose }: { doc: any; onChange: (d: any) => void; onSave: () => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [path, setPath] = useState<{ m: number; u: number; l: number } | null>(null);
  const [mode, setMode] = useState<'visual' | 'json'>('visual');
  const [raw, setRaw] = useState('');
  const isCourse = !!doc.modules;
  const lesson = path ? doc.modules[path.m].units[path.u].lessons[path.l] : null;
  const setLesson = (nl: any) => {
    const d = structuredClone(doc);
    d.modules[path!.m].units[path!.u].lessons[path!.l] = nl;
    onChange(d);
  };
  const addLesson = (m: number, u: number) => {
    const d = structuredClone(doc);
    const id = `${doc.id}-nova-aula-${Date.now().toString(36)}`;
    d.modules[m].units[u].lessons.push({ id, kind: 'lesson', title: { 'pt-BR': 'Nova aula', en: 'New lesson' }, objective: { 'pt-BR': '', en: '' }, minutes: 5, competencies: [], content: [{ type: 'text', body: { 'pt-BR': '', en: '' } }], exercises: [] });
    onChange(d);
    setPath({ m, u, l: d.modules[m].units[u].lessons.length - 1 });
  };
  return (
    <section className="card" aria-label={t('admin.editor')}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2>{t('admin.editor')}: {doc.id} v<input type="number" value={doc.version} onChange={(e) => onChange({ ...doc, version: Number(e.target.value) })} style={{ width: 90, display: 'inline-block' }} aria-label="version" /></h2>
        <div className="row">
          <button className="btn small ghost" onClick={() => { if (mode === 'visual') { setRaw(JSON.stringify(doc, null, 2)); setMode('json'); } else { try { onChange(JSON.parse(raw)); setMode('visual'); } catch (e: any) { alert(e.message); } } }}>{mode === 'visual' ? t('admin.json') : t('admin.editor')}</button>
          <button className="btn small" onClick={() => { if (mode === 'json') { try { const d = JSON.parse(raw); onChange(d); } catch (e: any) { alert(e.message); return; } } onSave(); }}>{t('admin.saveDraft')}</button>
          <button className="btn small ghost" onClick={onClose}>{t('common.close')}</button>
        </div>
      </div>
      {mode === 'json' ? <textarea value={raw} onChange={(e) => setRaw(e.target.value)} style={{ minHeight: 500 }} aria-label="JSON" /> : !isCourse ? <p className="muted">Use o modo JSON para diagnóstico e trilhas.</p> : (
        <div className="grid cols-3">
          <nav aria-label="Estrutura" style={{ maxHeight: 600, overflow: 'auto' }}>
            <LocField label="Título do curso" value={doc.title} onChange={(v) => onChange({ ...doc, title: v })} />
            <LocField label="Changelog" value={doc.changelog} onChange={(v) => onChange({ ...doc, changelog: v })} />
            {doc.modules.map((m: any, mi: number) => (
              <div key={m.id}>
                <strong className="small">{pick(m.title, lang)}</strong>
                {m.units.map((u: any, ui: number) => (
                  <ul key={u.id} style={{ paddingLeft: 12 }}>
                    {u.lessons.map((l: any, li: number) => <li key={l.id}><button className="btn small ghost" style={{ minHeight: 32 }} aria-current={path?.m === mi && path?.u === ui && path?.l === li} onClick={() => setPath({ m: mi, u: ui, l: li })}>{pick(l.title, lang)}</button></li>)}
                    <li><button className="btn small ghost" style={{ minHeight: 32 }} onClick={() => addLesson(mi, ui)}>+ aula</button></li>
                  </ul>
                ))}
              </div>
            ))}
          </nav>
          <div style={{ gridColumn: 'span 2' }}>
            {lesson ? (
              <div className="stack">
                <div className="field"><label>ID</label><input type="text" value={lesson.id} onChange={(e) => setLesson({ ...lesson, id: e.target.value })} /></div>
                <LocField label="Título" value={lesson.title} onChange={(v) => setLesson({ ...lesson, title: v })} />
                <LocField label="Objetivo" value={lesson.objective} onChange={(v) => setLesson({ ...lesson, objective: v })} />
                <div className="field"><label>Minutos</label><input type="number" value={lesson.minutes} onChange={(e) => setLesson({ ...lesson, minutes: Number(e.target.value) })} /></div>
                <h3>Conteúdo</h3>
                {(lesson.content || []).map((b: any, bi: number) => (
                  <div key={bi} className="card" style={{ background: 'var(--surface-2)' }}>
                    <span className="badge">{b.type}</span>
                    {b.body !== undefined && <LocField label="Texto" multiline value={b.body} onChange={(v) => { const c = [...lesson.content]; c[bi] = { ...b, body: v }; setLesson({ ...lesson, content: c }); }} />}
                    {b.type === 'code' && <textarea value={b.code} onChange={(e) => { const c = [...lesson.content]; c[bi] = { ...b, code: e.target.value }; setLesson({ ...lesson, content: c }); }} aria-label="code" />}
                  </div>
                ))}
                <div className="row">{['text', 'code', 'tip', 'analogy', 'alternative'].map((ty) => <button key={ty} className="btn small ghost" onClick={() => setLesson({ ...lesson, content: [...(lesson.content || []), ty === 'code' ? { type: 'code', language: 'java', code: '' } : { type: ty, body: { 'pt-BR': '', en: '' } }] })}>+ {ty}</button>)}</div>
                <h3>Exercícios</h3>
                {lesson.exercises.map((ex: any, ei: number) => <ExerciseEditor key={ei} ex={ex} onChange={(nex) => { const e = [...lesson.exercises]; if (nex) e[ei] = nex; else e.splice(ei, 1); setLesson({ ...lesson, exercises: e }); }} />)}
                <div className="row">{Object.keys(TEMPLATES).map((ty) => <button key={ty} className="btn small ghost" onClick={() => setLesson({ ...lesson, exercises: [...lesson.exercises, { id: `${lesson.id}-ex${lesson.exercises.length + 1}`, competency: lesson.competencies?.[0] || doc.competencies?.[0]?.id || '', ...structuredClone(TEMPLATES[ty]) }] })}>+ {ty}</button>)}</div>
              </div>
            ) : <p className="muted">Selecione uma aula na estrutura.</p>}
          </div>
        </div>
      )}
    </section>
  );
}

function ExerciseEditor({ ex, onChange }: { ex: any; onChange: (e: any | null) => void }) {
  const [json, setJson] = useState(() => JSON.stringify(ex, null, 2));
  const [err, setErr] = useState('');
  useEffect(() => setJson(JSON.stringify(ex, null, 2)), [ex]);
  return (
    <details className="card" style={{ background: 'var(--surface-2)' }}>
      <summary><code>{ex.id}</code> · {ex.type}</summary>
      <LocField label="Enunciado" multiline value={ex.prompt} onChange={(v) => onChange({ ...ex, prompt: v })} />
      <LocField label="Explicação" multiline value={ex.explanation} onChange={(v) => onChange({ ...ex, explanation: v })} />
      <label className="small">JSON completo do exercício (opções, gabarito, variantes)</label>
      <textarea value={json} onChange={(e) => setJson(e.target.value)} onBlur={() => { try { onChange(JSON.parse(json)); setErr(''); } catch (e: any) { setErr(e.message); } }} style={{ minHeight: 200 }} aria-label={`JSON ${ex.id}`} />
      {err && <div className="alert error small">{err}</div>}
      <button className="btn small danger" onClick={() => onChange(null)}>Remover</button>
    </details>
  );
}

function Preview({ data, onClose }: { data: any; onClose: () => void }) {
  const { lang } = useI18n();
  const [i, setI] = useState(0);
  if (!data.lessons) return <section className="card"><pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(data, null, 2).slice(0, 4000)}</pre><button className="btn small" onClick={onClose}>OK</button></section>;
  const l = data.lessons[i];
  return (
    <section className="card" aria-label="Prévia">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <select value={i} onChange={(e) => setI(Number(e.target.value))} aria-label="Aula" style={{ maxWidth: 420 }}>{data.lessons.map((x: any, k: number) => <option key={x.id} value={k}>{k + 1}. {pick(x.title, lang)} ({x.kind})</option>)}</select>
        <button className="btn small ghost" onClick={onClose}>✕</button>
      </div>
      <h2>{pick(l.title, lang)}</h2>
      <ContentBlocks blocks={l.content || []} />
      {l.exercises.map((ex: any) => <div key={ex.id} className="card"><ExercisePrompt ex={ex} /><ExerciseInput ex={ex} value={emptyAnswer(ex)} onChange={() => {}} disabled /></div>)}
    </section>
  );
}

function Metrics() {
  const { t } = useI18n();
  const [m, setM] = useState<any>(null);
  useEffect(() => { api('/api/admin/metrics').then(setM); }, []);
  const maxDaily = useMemo(() => Math.max(1, ...(m?.dailyAttempts || []).map((d: any) => Number(d.attempts))), [m]);
  if (!m) return <p className="muted">{t('common.loading')}</p>;
  const kpis = [['Usuários', m.users], ['Ativos 7d', m.activeLearners7d], ['Ativos 30d', m.activeLearners30d], ['Tentativas 7d', m.attempts7d], ['Aulas concluídas', m.lessonsCompleted], ['Tentativas offline', m.offlineAttempts]];
  return (
    <div className="stack">
      <div className="grid cols-3">{kpis.map(([k, v]) => <div key={k} className="card"><div className="small muted">{k}</div><div className="kpi">{v}</div></div>)}</div>
      <section className="card" aria-label="Tentativas por dia">
        <h2>Tentativas por dia (30 dias)</h2>
        <div className="row" style={{ alignItems: 'flex-end', gap: 3, height: 120 }} role="img" aria-label="Gráfico de barras de tentativas diárias">
          {m.dailyAttempts.map((d: any) => <div key={String(d.d)} title={`${d.d}: ${d.attempts} (${d.correct} certas)`} style={{ width: 12, height: `${(Number(d.attempts) / maxDaily) * 100}%`, background: 'var(--primary)', borderRadius: 3 }} />)}
        </div>
        <table className="sr-only"><tbody>{m.dailyAttempts.map((d: any) => <tr key={String(d.d)}><td>{String(d.d)}</td><td>{d.attempts}</td></tr>)}</tbody></table>
      </section>
      <section className="card table-wrap"><h2>Erros recorrentes (qualidade do conteúdo)</h2>
        <table><thead><tr><th>Curso</th><th>Exercício</th><th>Tentativas</th><th>Acerto</th></tr></thead>
          <tbody>{m.hardestExercises.map((e: any) => <tr key={e.exercise_id}><td>{e.course_id}</td><td><code>{e.exercise_id}</code></td><td>{e.attempts}</td><td>{Math.round((Number(e.correct) / Number(e.attempts)) * 100)}%</td></tr>)}</tbody></table>
      </section>
      <section className="card table-wrap"><h2>Conclusões por curso</h2><table><tbody>{m.completionsByCourse.map((c: any) => <tr key={c.course_id}><td>{c.course_id}</td><td>{c.completed}</td></tr>)}</tbody></table></section>
    </div>
  );
}

function Users() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [list, setList] = useState<any[]>([]);
  const load = () => api(`/api/admin/users?q=${encodeURIComponent(q)}`).then(setList);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = async (u: any, role: string) => {
    const roles = u.roles.includes(role) ? u.roles.filter((r: string) => r !== role) : [...u.roles, role];
    try { await api(`/api/admin/users/${u.id}/roles`, { method: 'PUT', body: { roles } }); load(); } catch (e: any) { alert(e.message); }
  };
  return (
    <div className="card table-wrap">
      <div className="row"><input type="text" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" style={{ maxWidth: 300 }} /><button className="btn small" onClick={load}>OK</button></div>
      <table><thead><tr><th>E-mail</th><th>Nome</th>{['EDITOR', 'ADMIN', 'COMMERCE_OPERATOR'].map((r) => <th key={r}>{r}</th>)}</tr></thead>
        <tbody>{list.map((u) => <tr key={u.id}><td>{u.email}</td><td>{u.displayName}</td>{['EDITOR', 'ADMIN', 'COMMERCE_OPERATOR'].map((r) => <td key={r}><input type="checkbox" aria-label={`${r} ${u.email}`} checked={u.roles.includes(r)} onChange={() => toggle(u, r)} /></td>)}</tr>)}</tbody></table>
      <p className="small muted">{t('admin.onlyAdmin')}</p>
    </div>
  );
}
