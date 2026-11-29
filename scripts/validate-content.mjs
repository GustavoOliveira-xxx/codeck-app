#!/usr/bin/env node
// Pré-validação estrutural dos arquivos de conteúdo do CodeCK (mesmas regras do validador Java,
// que é o autoritativo no fluxo de publicação). Uso: node scripts/validate-content.mjs [arquivos...]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['pt-BR', 'en'];
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const EX_TYPES = ['multiple_choice', 'true_false', 'fill_blank', 'order', 'match', 'output', 'debug', 'flowchart', 'code'];
const CODE_LANGS = ['java', 'c', 'cpp', 'csharp', 'python', 'javascript', 'typescript', 'sql'];
const NODE_KINDS = ['start', 'end', 'process', 'decision', 'io'];
const BLOCK_TYPES = ['text', 'analogy', 'code', 'flowchart', 'tip', 'alternative'];
const KINDS = ['lesson', 'mission', 'challenge', 'final'];

export function validateCourse(c) {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  const ids = new Map();
  const claim = (id, path) => {
    if (typeof id !== 'string' || !ID_RE.test(id)) return err(path, `ID inválido "${id}"`);
    if (ids.has(id)) err(path, `ID duplicado "${id}" (já usado em ${ids.get(id)})`);
    else ids.set(id, path);
  };
  const loc = (v, path, langs, required = true) => {
    if (v === undefined || v === null) { if (required) err(path, 'texto obrigatório ausente'); return; }
    if (typeof v !== 'object' || Array.isArray(v)) return err(path, 'esperado texto localizado {"pt-BR": ..., "en": ...}');
    for (const l of langs) if (typeof v[l] !== 'string' || !v[l].trim()) err(path, `tradução "${l}" ausente`);
    for (const k of Object.keys(v)) if (!LANGS.includes(k)) err(path, `idioma desconhecido "${k}"`);
  };
  const text = (v, path, langs) => {
    if (typeof v === 'string') { if (!v.length) err(path, 'texto vazio'); return; }
    loc(v, path, langs);
  };
  if (c.schemaVersion !== 1) err('schemaVersion', 'deve ser 1');
  claim(c.id, 'id');
  if (!Number.isInteger(c.version) || c.version < 1) err('version', 'inteiro >= 1');
  const cl = Array.isArray(c.languages) ? c.languages : [];
  if (!cl.length || cl.some((l) => !LANGS.includes(l))) err('languages', `use ${LANGS.join(', ')}`);
  loc(c.title, 'title', cl); loc(c.description, 'description', cl);
  if (!['complete', 'expanding'].includes(c.completeness)) err('completeness', 'complete ou expanding');
  loc(c.standard, 'standard', cl);
  if (c.versionCheck) { if (typeof c.versionCheck.command !== 'string') err('versionCheck.command', 'obrigatório'); loc(c.versionCheck.notes, 'versionCheck.notes', cl); }
  (c.objectives || []).forEach((o, i) => loc(o, `objectives[${i}]`, cl));
  if (!Array.isArray(c.objectives) || !c.objectives.length) err('objectives', 'liste ao menos um objetivo');
  (c.prerequisites || []).forEach((o, i) => loc(o, `prerequisites[${i}]`, cl));
  if (c.changelog) loc(c.changelog, 'changelog', cl);
  const levels = new Set();
  (c.levels || []).forEach((l, i) => { claim(l.id, `levels[${i}]`); levels.add(l.id); loc(l.title, `levels[${i}].title`, cl); });
  const comps = new Set();
  (c.competencies || []).forEach((k, i) => { claim(k.id, `competencies[${i}]`); comps.add(k.id); loc(k.title, `competencies[${i}].title`, cl); });
  const lessonKinds = new Map();

  const exercise = (e, path, langs, isVariant) => {
    if (!e || typeof e !== 'object') return err(path, 'exercício inválido');
    claim(e.id, `${path}.id`);
    if (!EX_TYPES.includes(e.type)) return err(path, `type desconhecido "${e.type}"`);
    if (![1, 2, 3].includes(e.difficulty)) err(`${path}.difficulty`, '1, 2 ou 3');
    if (!comps.has(e.competency)) err(`${path}.competency`, `competência inexistente "${e.competency}"`);
    loc(e.prompt, `${path}.prompt`, langs); loc(e.explanation, `${path}.explanation`, langs);
    if (e.hint) loc(e.hint, `${path}.hint`, langs);
    const opts = (min, max) => {
      if (!Array.isArray(e.options) || e.options.length < min || e.options.length > max) { err(`${path}.options`, `${min} a ${max} opções`); return new Set(); }
      const s = new Set();
      e.options.forEach((o, i) => { if (!o.id || s.has(o.id)) err(`${path}.options[${i}]`, 'id ausente ou repetido'); s.add(o.id); text(o.text, `${path}.options[${i}].text`, langs); if (o.feedback) loc(o.feedback, `${path}.options[${i}].feedback`, langs); });
      return s;
    };
    switch (e.type) {
      case 'multiple_choice': { const s = opts(2, 5); if (!s.has(e.answer)) err(`${path}.answer`, 'deve ser o id de uma opção'); break; }
      case 'true_false': if (typeof e.answer !== 'boolean') err(`${path}.answer`, 'true ou false'); break;
      case 'fill_blank': {
        const src = (e.code || '') + JSON.stringify(e.prompt || {});
        const n = ((e.code ?? (e.prompt?.[langs[0]] || '')).match(/___/g) || []).length;
        if (!Array.isArray(e.blanks) || !e.blanks.length) err(`${path}.blanks`, 'obrigatório');
        else { if (n !== e.blanks.length) err(`${path}.blanks`, `há ${n} lacunas "___" e ${e.blanks.length} blanks`); e.blanks.forEach((b, i) => { if (!Array.isArray(b.accept) || !b.accept.length || b.accept.some((a) => typeof a !== 'string' || !a.trim())) err(`${path}.blanks[${i}].accept`, 'lista de respostas aceitas'); }); }
        void src; break;
      }
      case 'order': {
        if (!Array.isArray(e.items) || e.items.length < 3 || e.items.length > 7) { err(`${path}.items`, '3 a 7 itens'); break; }
        const s = new Set(e.items.map((it) => it.id)); e.items.forEach((it, i) => text(it.text, `${path}.items[${i}].text`, langs));
        if (s.size !== e.items.length) err(`${path}.items`, 'ids repetidos');
        if (!Array.isArray(e.answer) || e.answer.length !== e.items.length || e.answer.some((a) => !s.has(a)) || new Set(e.answer).size !== e.answer.length) err(`${path}.answer`, 'permutação de todos os ids de items');
        break;
      }
      case 'match': {
        const L = e.left || [], R = e.right || [];
        if (L.length < 2 || L.length > 5 || L.length !== R.length) { err(path, '2 a 5 pares, mesmo número nos dois lados'); break; }
        L.forEach((it, i) => text(it.text, `${path}.left[${i}].text`, langs)); R.forEach((it, i) => text(it.text, `${path}.right[${i}].text`, langs));
        const ls = new Set(L.map((x) => x.id)), rs = new Set(R.map((x) => x.id));
        const a = e.answer || {};
        if (Object.keys(a).length !== L.length || Object.entries(a).some(([k, v]) => !ls.has(k) || !rs.has(v)) || new Set(Object.values(a)).size !== L.length) err(`${path}.answer`, 'mapa left.id -> right.id cobrindo todos os pares sem repetir');
        break;
      }
      case 'output': if (typeof e.code !== 'string') err(`${path}.code`, 'obrigatório'); if (!Array.isArray(e.accept) || !e.accept.length) err(`${path}.accept`, 'obrigatório'); break;
      case 'debug': {
        const s = opts(2, 5); if (!s.has(e.answer)) err(`${path}.answer`, 'id de opção');
        const lines = typeof e.code === 'string' ? e.code.split('\n').length : 0;
        if (!Number.isInteger(e.bugLine) || e.bugLine < 1 || e.bugLine > lines) err(`${path}.bugLine`, `linha entre 1 e ${lines}`);
        break;
      }
      case 'flowchart': {
        const s = opts(2, 6); const nodes = flow(e, path, langs);
        const slots = nodes.filter((n) => n.slot).map((n) => n.id);
        if (!slots.length) err(`${path}.nodes`, 'ao menos um nó com slot: true');
        const a = e.answer || {};
        if (Object.keys(a).length !== slots.length || slots.some((sl) => !s.has(a[sl]))) err(`${path}.answer`, 'mapa slot -> id de opção para cada slot');
        break;
      }
      case 'code': {
        if (isVariant) err(path, 'variantes não podem ser do tipo code');
        if (!CODE_LANGS.includes(e.language)) err(`${path}.language`, CODE_LANGS.join(', '));
        if (typeof e.starter !== 'string') err(`${path}.starter`, 'obrigatório');
        if (!Array.isArray(e.tests) || !e.tests.length || e.tests.some((t) => typeof t.expected !== 'string')) err(`${path}.tests`, 'lista de {stdin, expected}');
        if (e.language === 'sql' && typeof e.setup !== 'string') err(`${path}.setup`, 'obrigatório para sql');
        if (!e.alternative) err(`${path}.alternative`, 'obrigatório');
        else if (e.alternative.type === 'code') err(`${path}.alternative`, 'não pode ser code');
        else exercise(e.alternative, `${path}.alternative`, langs, true);
        break;
      }
    }
    if (e.variants) {
      if (isVariant) err(`${path}.variants`, 'variantes não têm variants');
      else e.variants.forEach((v, i) => exercise(v, `${path}.variants[${i}]`, langs, true));
    }
  };
  const flow = (b, path, langs) => {
    const nodes = Array.isArray(b.nodes) ? b.nodes : [];
    if (nodes.length < 2) err(`${path}.nodes`, 'ao menos 2 nós');
    const ns = new Set();
    nodes.forEach((n, i) => { if (!n.id || ns.has(n.id)) err(`${path}.nodes[${i}]`, 'id ausente ou repetido'); ns.add(n.id); if (!NODE_KINDS.includes(n.kind)) err(`${path}.nodes[${i}].kind`, NODE_KINDS.join(', ')); text(n.label, `${path}.nodes[${i}].label`, langs); });
    (b.edges || []).forEach((ed, i) => { if (!ns.has(ed.from) || !ns.has(ed.to)) err(`${path}.edges[${i}]`, 'from/to devem referenciar nós'); if (ed.label) text(ed.label, `${path}.edges[${i}].label`, langs); });
    return nodes;
  };
  const lesson = (l, path, langs, expectedKinds) => {
    if (!l || typeof l !== 'object') return err(path, 'aula inválida');
    claim(l.id, `${path}.id`);
    if (!KINDS.includes(l.kind) || (expectedKinds && !expectedKinds.includes(l.kind))) err(`${path}.kind`, `esperado ${(expectedKinds || KINDS).join(' ou ')}`);
    lessonKinds.set(l.id, l.kind);
    loc(l.title, `${path}.title`, langs); loc(l.objective, `${path}.objective`, langs);
    if (!Number.isInteger(l.minutes) || l.minutes < 2 || l.minutes > 20) err(`${path}.minutes`, '2 a 20');
    (l.competencies || []).forEach((k) => { if (!comps.has(k)) err(`${path}.competencies`, `competência inexistente "${k}"`); });
    (l.content || []).forEach((b, i) => {
      const p = `${path}.content[${i}]`;
      if (!BLOCK_TYPES.includes(b.type)) return err(p, `tipo de bloco desconhecido "${b.type}"`);
      if (b.type === 'code') { if (typeof b.code !== 'string') err(p, 'code obrigatório'); if (b.caption) loc(b.caption, `${p}.caption`, langs); }
      else if (b.type === 'flowchart') { flow(b, p, langs); if (b.caption) loc(b.caption, `${p}.caption`, langs); }
      else loc(b.body, `${p}.body`, langs);
    });
    if (l.kind === 'lesson' && !(l.content || []).length) err(`${path}.content`, 'aula precisa de explicação');
    const ex = l.exercises || [];
    if (!ex.length) err(`${path}.exercises`, 'ao menos um exercício');
    if (!ex.some((e) => e.required !== false)) err(`${path}.exercises`, 'ao menos um exercício obrigatório');
    ex.forEach((e, i) => exercise(e, `${path}.exercises[${i}]`, langs, false));
    if (l.passScore !== undefined && (typeof l.passScore !== 'number' || l.passScore <= 0 || l.passScore > 1)) err(`${path}.passScore`, 'entre 0 e 1');
  };
  (c.modules || []).forEach((m, mi) => {
    const p = `modules[${mi}]`;
    claim(m.id, `${p}.id`);
    const ml = Array.isArray(m.languages) ? m.languages : [];
    if (!ml.length || ml.some((l) => !cl.includes(l))) err(`${p}.languages`, 'subconjunto não vazio de languages do curso');
    if (!levels.has(m.level)) err(`${p}.level`, `nível inexistente "${m.level}"`);
    loc(m.title, `${p}.title`, cl); loc(m.summary, `${p}.summary`, cl);
    if (!['available', 'expanding'].includes(m.status)) err(`${p}.status`, 'available ou expanding');
    const units = m.units || [];
    if (m.status === 'available' && !units.some((u) => (u.lessons || []).length)) err(`${p}.units`, 'módulo disponível precisa de aulas');
    units.forEach((u, ui) => {
      claim(u.id, `${p}.units[${ui}].id`); loc(u.title, `${p}.units[${ui}].title`, ml);
      (u.lessons || []).forEach((l, li) => lesson(l, `${p}.units[${ui}].lessons[${li}]`, ml, ['lesson', 'mission']));
    });
    if (m.challenge) lesson(m.challenge, `${p}.challenge`, ml, ['challenge']);
  });
  if (!(c.modules || []).some((m) => m.status === 'available')) err('modules', 'ao menos um módulo disponível');
  if (c.finalAssessment) lesson(c.finalAssessment, 'finalAssessment', cl, ['final']);
  for (const [id, path] of ids) {
    if (id !== c.id && !levels.has(id) && !id.startsWith(`${c.id}-`)) err(path, `ID "${id}" deve começar com "${c.id}-"`);
  }
  if (c.completeness === 'complete') {
    if (!c.finalAssessment) err('finalAssessment', 'obrigatório em curso complete');
    if ((c.modules || []).some((m) => m.status !== 'available')) err('completeness', 'curso complete não pode ter módulos em expansão');
  }
  (c.projects || []).forEach((pr, i) => {
    claim(pr.id, `projects[${i}].id`); loc(pr.title, `projects[${i}].title`, cl); loc(pr.description, `projects[${i}].description`, cl);
    if (!Array.isArray(pr.missions) || !pr.missions.length) err(`projects[${i}].missions`, 'obrigatório');
    (pr.missions || []).forEach((mid) => { if (lessonKinds.get(mid) !== 'mission') err(`projects[${i}].missions`, `"${mid}" não é aula kind=mission`); });
  });
  return errors;
}

function main() {
  const args = process.argv.slice(2);
  const dir = join(root, 'content', 'courses');
  const files = args.length ? args : (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => join(dir, f)) : []);
  let failed = 0;
  for (const f of files) {
    let data;
    try { data = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.error(`✗ ${f}: JSON inválido: ${e.message}`); failed++; continue; }
    const errs = validateCourse(data);
    const lessons = (data.modules || []).flatMap((m) => (m.units || []).flatMap((u) => u.lessons || []));
    const exercises = lessons.reduce((n, l) => n + (l.exercises || []).length, 0);
    if (errs.length) { failed++; console.error(`✗ ${f} (${errs.length} erros)`); errs.slice(0, 50).forEach((e) => console.error('   - ' + e)); }
    else console.log(`✓ ${f}: ${(data.modules || []).length} módulos, ${lessons.length} aulas, ${exercises} exercícios`);
  }
  process.exit(failed ? 1 : 0);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
