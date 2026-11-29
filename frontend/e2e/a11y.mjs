// Auditoria automática de acessibilidade (axe-core, WCAG 2.1 A/AA) nas telas principais.
// Uso: node e2e/a11y.mjs  (mesmos pré-requisitos de e2e/run.mjs)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173';
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch();
let total = 0;

async function audit(page, name) {
  await page.waitForLoadState('networkidle');
  await page.addScriptTag({ content: axeSource });
  const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations
    .filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.target?.join(' ') })));
  total += res.length;
  console.log(`${res.length ? '✗' : '✓'} ${name}${res.length ? ': ' + res.map((r) => `${r.id}(${r.impact}, ${r.nodes}: ${r.sample})`).join('; ') : ''}`);
}

for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ colorScheme: scheme, locale: 'pt-BR' });
  const page = await ctx.newPage();
  console.log(`--- tema ${scheme}`);
  for (const [path, name] of [['/', 'landing'], ['/entrar', 'login'], ['/cadastro', 'cadastro'], ['/catalogo', 'catálogo'], ['/cursos/java', 'curso java'], ['/verificar', 'verificar certificado'], ['/demo', 'loja demo']]) {
    await page.goto(BASE + path); await audit(page, name);
  }
  await page.goto(BASE + '/aulas/html-estrutura'); await audit(page, 'aula (introdução)');
  await page.getByRole('button', { name: 'Começar exercícios' }).click(); await audit(page, 'aula (exercício)');
  // Área autenticada
  await page.goto(BASE + '/entrar');
  await page.getByLabel('E-mail').fill('estudante@codeck.local');
  await page.getByLabel('Senha').fill(process.env.SEED_PASSWORD || 'codeck-dev-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/aprender|boas-vindas/);
  for (const [path, name] of [['/boas-vindas', 'onboarding'], ['/aprender', 'aprender'], ['/praticar', 'praticar'], ['/laboratorio', 'laboratório'], ['/perfil', 'perfil'], ['/trilhas', 'trilhas']]) {
    await page.goto(BASE + path); await audit(page, name);
  }
  await ctx.close();
}
await browser.close();
console.log(total ? `\n${total} problemas sérios/críticos` : '\nSem problemas sérios ou críticos');
process.exit(total ? 1 : 0);
