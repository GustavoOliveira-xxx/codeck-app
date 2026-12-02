// Verifica o laboratório de design (estúdio com abas): fluxo completo nas seis interfaces (retomar, errar, dica,
// tentar de novo, acertar, ofensiva), botões com toque, mouse e teclado, código consertado no acerto, combinações
// prontas, galeria de animações, aba Zolack (só os cinco GIFs originais, tamanho original), cenários da ofensiva,
// movimento reduzido (quadro parado do próprio GIF) e axe (WCAG 2.1 AA).
// Uso: BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-check.mjs  (ou o Vite: .../design-lab-v2.html)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4181/';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch();
let failures = 0;
const ok = (m) => console.log('✓ ' + m);
const bad = (m) => { failures++; console.log('✗ ' + m); };
const url = (hash) => `${BASE}?r=${Math.random().toString(36).slice(2)}#${hash}`;
const ALL_GIF = 'z=1111101';
// O Zolack só pode vir dos cinco GIFs originais (ou do quadro parado extraído deles).
async function onlyGifs(page, label) {
  const srcs = await page.evaluate(() => [...document.querySelectorAll('.zgif img, .zolack img')].map((i) => i.currentSrc || i.src));
  const wrong = srcs.filter((s) => !/\/zolack\/(acenar|pensar|comemorar|repouso|carinho)(\.gif|-parado\.png)$/.test(new URL(s).pathname));
  const banned = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\.(glb|webp)(\?|$)|zolack3d/.test(n)));
  if (wrong.length || banned.length) bad(`${label}: Zolack fora dos GIFs originais (${[...wrong, ...banned].join(', ')})`); else ok(`${label}: Zolack só com os GIFs originais (${srcs.length})`);
}
const HINT = { manual: 'Ver dica', bancada: 'Dica', oficina: 'Pedir pista', trilha: 'Dica', terminal: '--dica', arcade: 'Power-up: dica' };

async function audit(page, label, include) {
  await page.addScriptTag({ content: axe });
  const res = await page.evaluate(async (inc) => (await window.axe.run(inc ? { include: [inc] } : document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(' ')})`), include || null);
  if (res.length) bad(`axe ${label}: ${res.join('; ')}`); else ok(`axe ${label}: sem violações`);
}
const streakLabel = (page) => page.getByRole('button', { name: /^Ofensiva: / }).first().getAttribute('aria-label');

const RUNS = [['manual', 'mobile'], ['bancada', 'mobile'], ['oficina', 'mobile'], ['trilha', 'mobile'], ['terminal', 'mobile'], ['arcade', 'mobile'], ['manual', 'desktop'], ['trilha', 'desktop'], ['arcade', 'desktop']];
for (const [id, vp] of RUNS) {
  const ctx = await browser.newContext({ viewport: vp === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 820 }, hasTouch: vp === 'mobile', locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => bad(`${id}/${vp}: erro de página ${e.message}`));
  const tag = `${id}/${vp}`;
  try {
    await page.goto(url(`p=${id}&m=home&s=primeira&${ALL_GIF}&bg=nenhum&full=1`));
    if (!(await streakLabel(page)).startsWith('Ofensiva: 18 dias. Hoje pendente')) throw new Error('contador inicial');
    await page.getByRole('button', { name: /continuar( aula)?/i }).first().click();
    const line7 = page.locator('.cl-line').nth(6);
    if (vp === 'mobile') await line7.tap(); else await line7.click();
    await page.locator('.fo-opt').nth(1).click();
    const verify = page.getByRole('button', { name: 'Verificar' });
    await verify.focus();
    await page.keyboard.down(' ');
    const pressed = await verify.getAttribute('data-down');
    await page.keyboard.up(' ');
    if (pressed === null) bad(`${tag}: Espaço não deixou o botão apertado`);
    await page.getByText('Linha certa. A correção ainda não.').first().waitFor();
    if (!(await page.locator('[data-fix="option"].gaze').count())) throw new Error('olhar não foi para as correções');
    await page.locator('.fb').getByRole('button', { name: HINT[id] }).click();
    await page.getByText('Procure o elemento que descreve a página', { exact: false }).first().waitFor();
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    if (!(await page.evaluate(() => !!document.activeElement?.closest('[data-fix="option"]')))) bad(`${tag}: foco não voltou para as correções`);
    if (!(await page.locator('.cl-line').nth(6).locator('input').isChecked())) bad(`${tag}: a linha certa foi desmarcada no retry`);
    await page.locator('.fo-opt').nth(0).click();
    if (vp === 'mobile') await page.getByRole('button', { name: 'Verificar' }).tap(); else await page.getByRole('button', { name: 'Verificar' }).click();
    await page.getByText('Correto!').first().waitFor();
    await page.locator('.cl-fixed').first().waitFor({ timeout: 4000 });
    if (!(await streakLabel(page)).startsWith('Ofensiva: 18 dias')) bad(`${tag}: contador mudou antes da conclusão`);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByText('Aula concluída').first().waitFor();
    await page.getByText('Dia garantido. 19 dias seguidos.').waitFor({ timeout: 6000 });
    // Volta para Aprender: o contador da ofensiva já mostra o novo total e o dia garantido.
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('button[aria-label^="Ofensiva: "]')].some((b) => b.getAttribute('aria-label').startsWith('Ofensiva: 19 dias. Hoje garantido')), null, { timeout: 6000 });
    ok(`${tag}: retomar, errar, olhar na parte corrigível, dica, tentar de novo, acertar, código consertado e ofensiva 18 → 19 na conclusão`);
    await page.getByRole('button', { name: /^Ofensiva: / }).first().click();
    await page.getByRole('dialog', { name: '19 dias seguidos' }).waitFor();
    await page.keyboard.press('Escape');
    if (await page.getByRole('dialog', { name: '19 dias seguidos' }).count()) bad(`${tag}: Esc não fechou o histórico`);
    else ok(`${tag}: histórico, recorde e proteções abrem pelo contador e fecham com Esc`);
  } catch (e) { bad(`${tag}: ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}

// Acerto: o código aparece corrigido e o GIF do acerto fica ao lado da explicação, com o botão à vista.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(url(`p=manual&m=correct&s=primeira&${ALL_GIF}&bg=nenhum&full=1`));
  try {
    await page.locator('.cl-fixed').waitFor({ timeout: 6000 });
    await page.locator('.fb-text .zgif img[src$="carinho.gif"]').waitFor({ timeout: 4000 });
    const btn = await page.getByRole('button', { name: 'Continuar', exact: true }).boundingBox();
    if (!btn || btn.y + btn.height > 844) throw new Error('botão Continuar fora da tela');
    ok('acerto: código corrigido, GIF ao lado da explicação e Continuar à vista');
    await onlyGifs(page, 'acerto');
  } catch (e) { bad(`acerto: ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}

// Estúdio, combinações, galeria, teatro e ofensiva na página do lab.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => bad(`lab: erro de página ${e.message}`));
  try {
    await page.goto(url('tab=estudio&d=mobile'));
    await page.getByRole('button', { name: /Hacker noturno/ }).click();
    const mix = page.locator('#lab-stage .lab-mix').first();
    await page.waitForFunction(() => document.querySelector('#lab-stage .p-terminal') !== null, null, { timeout: 5000 });
    const attrs = await mix.evaluate((el) => [el.dataset.pal, el.dataset.bg, el.getAttribute('data-a-wrong')].join('|'));
    if (attrs !== 'matrix|codigo|glitch') bad(`combinação pronta não aplicou tudo (${attrs})`); else ok('combinação pronta aplica interface, paleta, fundo e animações de uma vez');
    await page.locator('.abg canvas, .abg').first().waitFor();
    for (const p of ['Trilha', 'Arcade', 'Bancada de programação']) {
      await page.locator('.ctl-card', { hasText: p }).click();
    }
    ok('troca entre interfaces no estúdio');
    await page.getByRole('button', { name: 'Tocar o fluxo completo' }).first().click();
    await page.locator('#lab-stage').getByText('Linha certa. A correção ainda não.').first().waitFor({ timeout: 9000 });
    await page.getByRole('button', { name: 'Parar o fluxo' }).first().click();
    ok('fluxo automático toca as cenas (chegou ao erro)');

    await page.getByRole('tab', { name: 'Animações' }).click();
    const card = page.locator('.ag-card', { hasText: 'Parte que o estudante pode corrigir' });
    await card.getByRole('radio', { name: /Glitch/ }).click();
    if ((await page.locator('.lab-side .lab-mix').first().getAttribute('data-a-wrong')) !== 'glitch') bad('estilo da galeria não chegou à prévia'); else ok('galeria: escolher um estilo aplica na prévia');
    await page.getByRole('button', { name: 'Tocar todas' }).click();
    if ((await page.locator('.ag-card').count()) < 12) bad('galeria com menos de 12 eventos'); else ok('galeria com 12 eventos e estilos separados');

    await page.getByRole('tab', { name: 'Zolack' }).click();
    const grid = page.locator('.zg-grid .zgif');
    const shown = await grid.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    await page.getByRole('button', { name: 'Ver no tamanho original' }).click();
    const orig = await grid.evaluateAll((els) => els.map((e) => [Math.round(e.getBoundingClientRect().width), e.querySelector('img').naturalWidth]));
    if (shown.some((w) => w !== 160) || orig.some(([w, n]) => w !== n || n < 310)) bad(`tamanho original: ${JSON.stringify({ shown, orig })}`);
    else ok('aba Zolack: 160 px na tela do celular e, em "Ver no tamanho original", a largura do arquivo');
    await page.getByRole('button', { name: 'Ver no tamanho original' }).click();
    await onlyGifs(page, 'aba Zolack');
    await page.locator('.zt-spot', { hasText: 'Acerto' }).getByText('Carinho').click();

    await page.getByRole('tab', { name: 'Ofensiva' }).click();
    const sim = page.locator('.of');
    const side = page.locator('.lab-side');
    await sim.locator('.of-card').filter({ hasText: 'Uso de uma proteção' }).getByRole('button', { name: 'Simular' }).click();
    await side.getByText('Uma proteção cobriu ontem. Sua sequência continua.').waitFor();
    await sim.getByText('18 dias · hoje pendente · recorde 21 dias · 1 de 2 proteções', { exact: false }).waitFor();
    ok('proteção: ontem coberto, sequência em 18 e 1 proteção restante');
    await sim.locator('.of-card').filter({ hasText: 'Marco de 30 dias' }).getByRole('button', { name: 'Simular' }).click();
    await side.getByRole('button', { name: 'Continuar', exact: true }).click();
    await side.getByRole('dialog', { name: 'Marco de 30 dias' }).waitFor({ timeout: 6000 });
    await side.getByRole('button', { name: 'Seguir estudando' }).click();
    await sim.getByRole('button', { name: 'Concluir outra aula hoje' }).click();
    await side.getByText('Hoje já estava garantido. Continua em 30 dias.').waitFor();
    await page.waitForTimeout(1800);
    if (await side.getByRole('dialog', { name: 'Marco de 30 dias' }).count()) bad('marco comemorado duas vezes'); else ok('marco: comemoração grande uma vez; a aula seguinte só confirma o dia');

    await page.getByRole('tab', { name: 'Minha escolha' }).click();
    await page.locator('.mc-table tr', { hasText: 'Acerto' }).getByText('Carinho').waitFor();
    ok('minha escolha: resumo reflete as escolhas feitas nas abas');
  } catch (e) { bad(`lab: ${String(e.message).split('\n')[0]}`); }
  for (const t of ['estudio', 'animacoes', 'zolack', 'ofensiva', 'escolha']) {
    await page.goto(url(`tab=${t}&d=mobile&${ALL_GIF}`));
    await page.waitForTimeout(800);
    await audit(page, `aba ${t}`);
  }
  await ctx.close();
}

// Movimento reduzido do sistema.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(url('p=oficina&m=done&s=marco&full=1'));
  await page.locator('.lab-mix[data-level="reduzido"][data-a-press="reduzido"]').waitFor();
  await page.getByRole('dialog', { name: 'Marco de 30 dias' }).waitFor();
  const still = await page.locator('.ms-stage .zgif img').getAttribute('src');
  if (!still?.endsWith('comemorar-parado.png')) bad(`movimento reduzido sem o quadro parado do GIF (${still})`); else ok('movimento reduzido: Zolack no quadro parado do próprio GIF, significado em texto e ícone');
  await ctx.close();
}

// axe nas telas principais de cada interface.
for (const id of ['manual', 'bancada', 'oficina', 'trilha', 'terminal', 'arcade']) {
  for (const m of ['home', 'error', 'done']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(url(`p=${id}&m=${m}&s=primeira&${ALL_GIF}&full=1`));
    await page.waitForTimeout(700);
    await audit(page, `${id} ${m}`, '.lab-viewport');
    await ctx.close();
  }
}

await browser.close();
console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo');
process.exit(failures ? 1 : 0);
