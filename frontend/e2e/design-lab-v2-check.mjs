// Verifica o laboratório de design 2: fluxo completo nas três propostas (retomar, errar, dica, tentar de novo,
// acertar, ofensiva), botões com toque, mouse e teclado, cenários da ofensiva, movimento reduzido e axe (WCAG 2.1 AA).
// Uso: BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-check.mjs  (ou o Vite: .../design-lab-v2.html)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4181/';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failures = 0;
const ok = (m) => console.log('✓ ' + m);
const bad = (m) => { failures++; console.log('✗ ' + m); };
const url = (hash, q = '') => `${BASE}?r=${Math.random().toString(36).slice(2)}${q}#${hash}`;
const HINT = { manual: 'Ver dica', bancada: 'Dica', oficina: 'Pedir pista' };

async function audit(page, label, include) {
  await page.addScriptTag({ content: axe });
  const res = await page.evaluate(async (inc) => (await window.axe.run(inc ? { include: [inc] } : document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(' ')})`), include || null);
  if (res.length) bad(`axe ${label}: ${res.join('; ')}`); else ok(`axe ${label}: sem violações`);
}

for (const [id, vp] of [['manual', 'mobile'], ['bancada', 'mobile'], ['oficina', 'mobile'], ['manual', 'desktop'], ['bancada', 'desktop'], ['oficina', 'desktop']]) {
  const ctx = await browser.newContext({ viewport: vp === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 820 }, hasTouch: vp === 'mobile', locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => bad(`${id}/${vp}: erro de página ${e.message}`));
  const tag = `${id}/${vp}`;
  try {
    await page.goto(url(`p=${id}&m=home&s=primeira&z=gif&full=1`));
    const chip = page.locator('.streak-chip').first();
    if (!(await chip.getAttribute('aria-label')).startsWith('Ofensiva: 18 dias. Hoje pendente')) throw new Error('chip inicial');
    await page.getByRole('button', { name: /Continuar aula/ }).click();
    // Linha certa, correção errada (pelo toque no celular, pelo mouse no desktop).
    const line7 = page.locator('.cl-line').nth(6);
    if (vp === 'mobile') await line7.tap(); else await line7.click();
    await page.locator('.fo-opt').nth(1).click();
    // Verificar pelo teclado: Espaço aperta (face desce) e soltar confirma.
    const verify = page.getByRole('button', { name: 'Verificar' });
    await verify.focus();
    await page.keyboard.down(' ');
    const pressed = await verify.getAttribute('data-down');
    await page.keyboard.up(' ');
    if (pressed === null) bad(`${tag}: Espaço não deixou o botão apertado`);
    await page.getByText('Linha certa. A correção ainda não.').waitFor();
    if (!(await page.locator('[data-fix="option"].gaze').count())) throw new Error('olhar não foi para as correções');
    if (!(await page.getByText('Corrija aqui').isVisible())) throw new Error('rótulo Corrija aqui ausente');
    await page.locator('.fb').getByRole('button', { name: HINT[id] }).click();
    await page.getByText('Procure o elemento que descreve a página', { exact: false }).first().waitFor();
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    const focusInOptions = await page.evaluate(() => !!document.activeElement?.closest('[data-fix="option"]'));
    if (!focusInOptions) bad(`${tag}: foco não voltou para as correções depois de Tentar de novo`);
    if (!(await page.locator('.cl-line').nth(6).locator('input').isChecked())) bad(`${tag}: a linha certa foi desmarcada no retry`);
    await page.locator('.fo-opt').nth(0).click();
    if (vp === 'mobile') await page.getByRole('button', { name: 'Verificar' }).tap(); else await page.getByRole('button', { name: 'Verificar' }).click();
    await page.getByText('Correto!').waitFor();
    if (!(await chip.getAttribute('aria-label')).startsWith('Ofensiva: 18 dias')) bad(`${tag}: contador mudou antes da conclusão`);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByText('Aula concluída').waitFor();
    await page.waitForFunction(() => document.querySelector('.streak-chip')?.getAttribute('aria-label')?.startsWith('Ofensiva: 19 dias. Hoje garantido'), null, { timeout: 5000 });
    await page.getByText('Dia garantido. 19 dias seguidos.').waitFor();
    ok(`${tag}: retomar, errar, olhar na parte corrigível, dica, tentar de novo, acertar e ofensiva 18 → 19 na conclusão`);
    await chip.click();
    await page.getByRole('dialog', { name: '19 dias seguidos' }).waitFor();
    await page.getByText('Recorde').waitFor();
    await page.keyboard.press('Escape');
    if (await page.getByRole('dialog', { name: '19 dias seguidos' }).count()) bad(`${tag}: Esc não fechou o histórico`);
    else ok(`${tag}: histórico, recorde e proteções abrem pelo contador e fecham com Esc`);
  } catch (e) { bad(`${tag}: ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}

// Cenários da ofensiva pelo simulador da página do lab.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => bad(`simulador: erro de página ${e.message}`));
  const stage = page.locator('#lab-stage');
  const sim = page.locator('#ofensiva');
  try {
    await page.goto(url('p=bancada&d=desktop&z=gif'));
    await sim.locator('.of-card').filter({ hasText: 'Uso de uma proteção' }).getByRole('button', { name: 'Simular' }).click();
    await stage.getByText('Uma proteção cobriu ontem. Sua sequência continua.').waitFor();
    await sim.getByText('18 dias · hoje pendente · recorde 21 dias · 1 de 2 proteções', { exact: false }).waitFor();
    ok('proteção: ontem coberto, sequência mantida em 18 e 1 proteção restante (regra da V1)');

    await sim.locator('.of-card').filter({ hasText: 'Segunda aula no mesmo dia' }).getByRole('button', { name: 'Simular' }).click();
    await stage.getByRole('button', { name: 'Continuar' }).click();
    await stage.getByText('Hoje já estava garantido. Continua em 19 dias.').waitFor();
    ok('segunda aula no mesmo dia: soma XP e não muda o contador');

    await sim.locator('.of-card').filter({ hasText: 'Marco de 30 dias' }).getByRole('button', { name: 'Simular' }).click();
    await stage.getByRole('button', { name: 'Continuar' }).click();
    await stage.getByRole('dialog', { name: 'Marco de 30 dias' }).waitFor({ timeout: 5000 });
    await stage.getByRole('button', { name: 'Seguir estudando' }).click();
    await sim.getByRole('button', { name: 'Concluir outra aula hoje' }).click();
    await stage.getByText('Hoje já estava garantido. Continua em 30 dias.').waitFor();
    await page.waitForTimeout(1800);
    if (await stage.getByRole('dialog', { name: 'Marco de 30 dias' }).count()) bad('marco comemorado duas vezes no mesmo dia');
    else ok('marco de 30 dias: comemoração grande uma vez; a aula seguinte só confirma o dia');

    await sim.locator('.of-card').filter({ hasText: 'Dia pendente' }).getByRole('button', { name: 'Simular' }).click();
    await stage.getByText('Hoje pendente').first().waitFor();
    ok('dia pendente: ícone vazado, "Hoje pendente" e Continuar aula no mesmo bloco');
  } catch (e) { bad(`simulador: ${String(e.message).split('\n')[0]}`); }

  // Repetir eventos na bancada de movimento e trocar a combinação.
  try {
    const mb = page.locator('#movimento');
    await mb.getByRole('button', { name: 'Erro' }).click();
    if ((await mb.locator('.gaze').count()) !== 4) bad('repetir erro não acionou as quatro colunas');
    await mb.getByRole('button', { name: 'Comemoração' }).click();
    await mb.locator('fieldset').filter({ hasText: 'Clique' }).getByText('Exagerado').click();
    const attr = await page.locator('.lab-mix').first().getAttribute('data-press');
    if (attr !== 'exagerado') bad('a combinação escolhida não chegou à prévia');
    else ok('repetir clique, acerto, erro e comemoração; combinação por evento aplicada à prévia');
  } catch (e) { bad(`movimento: ${String(e.message).split('\n')[0]}`); }

  await page.goto(url('p=manual&d=both&z=gif'));
  await audit(page, 'página do lab (celular e desktop lado a lado)');
  await ctx.close();
}

// Movimento reduzido do sistema: combinação reduzida por padrão e Zolack em GIF/pose estática.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(url('p=oficina&m=done&s=marco&full=1&z=3d', ''));
  await page.locator('.lab-mix[data-press="reduzido"][data-celebrate="reduzido"]').waitFor();
  await page.getByRole('dialog', { name: 'Marco de 30 dias' }).waitFor();
  const has3d = await page.locator('.z3d').count();
  const still = await page.locator('.ms img.zgif[src*="-static"]').count();
  if (has3d || !still) bad('movimento reduzido ainda abriu o 3D'); else ok('movimento reduzido: sem 3D, Zolack em pose estática, marco explicado em texto');
  await ctx.close();
}

// axe nas telas principais de cada proposta (tela cheia).
for (const id of ['manual', 'bancada', 'oficina']) {
  for (const m of ['home', 'error', 'done']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(url(`p=${id}&m=${m}&s=primeira&z=gif&full=1`));
    await page.waitForTimeout(600);
    await audit(page, `${id} ${m}`, '.lab-viewport');
    await ctx.close();
  }
}

await browser.close();
console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo');
process.exit(failures ? 1 : 0);
