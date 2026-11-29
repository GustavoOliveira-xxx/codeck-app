#!/usr/bin/env node
// Importação automatizável de conteúdo pela API (mesmo contrato da carga inicial e da tela de administração).
// Uso: CODECK_API=http://127.0.0.1:8080 CODECK_EMAIL=editor@... CODECK_PASSWORD=... node scripts/import-content.mjs content/courses/java.json [--publish]
// O fluxo é rascunho -> validação -> (prévia na administração) -> publicação; --publish exige papel ADMIN.
import { readFileSync } from 'node:fs';

const api = process.env.CODECK_API || 'http://127.0.0.1:8080';
const args = process.argv.slice(2);
const publish = args.includes('--publish');
const files = args.filter((a) => !a.startsWith('--'));
if (!files.length || !process.env.CODECK_EMAIL || !process.env.CODECK_PASSWORD) {
  console.error('Uso: CODECK_API=... CODECK_EMAIL=... CODECK_PASSWORD=... node scripts/import-content.mjs <arquivo.json>... [--publish]');
  process.exit(2);
}
const jar = new Map();
async function call(method, path, body) {
  const headers = { 'Content-Type': 'application/json', Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
  if (method !== 'GET') headers['X-CSRF-Token'] = jar.get('codeck_csrf') || '';
  const res = await fetch(api + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  for (const c of res.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const [k, ...v] = kv.split('='); jar.set(k, v.join('=')); }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${data?.error}: ${data?.message}`), { data });
  return data;
}
await call('GET', '/api/auth/me');
await call('POST', '/api/auth/login', { email: process.env.CODECK_EMAIL, password: process.env.CODECK_PASSWORD });
let failed = 0;
for (const f of files) {
  try {
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    const imp = await call('POST', '/api/admin/content/import', doc);
    const v = await call('POST', `/api/admin/content/${imp.contentId}/versions/${imp.version}/validate`);
    if (v.errors.length) { failed++; console.error(`✗ ${f}: ${v.errors.length} erros`); v.errors.slice(0, 30).forEach((e) => console.error('   - ' + e)); continue; }
    console.log(`✓ ${f}: ${imp.contentId} v${imp.version} validado (${v.status})`);
    if (publish) { const p = await call('POST', `/api/admin/content/${imp.contentId}/versions/${imp.version}/publish`); console.log(`  publicado: ${p.status}`); }
  } catch (e) { failed++; console.error(`✗ ${f}: ${e.message}`); (e.data?.details || []).slice(0, 20).forEach((d) => console.error('   - ' + d)); }
}
process.exit(failed ? 1 : 0);
