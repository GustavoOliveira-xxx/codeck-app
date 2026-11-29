// Verifica o laboratório de design: fluxo interativo completo nas três propostas, salto para a linha
// sem perder o editor (celular da Bancada) e auditoria axe (WCAG 2.1 AA). Uso: BASE_URL=... node e2e/design-lab-check.mjs
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4180/';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch();
let failures = 0;
const ok = (m) => console.log('✓ ' + m);
const bad = (m) => { failures++; console.log('✗ ' + m); };
const FLOW = {
  manual: { run: /^Conferir/, hint: 'Ver dica¹', fix: 'Reordenar as condições (demonstração)', done: 'Todos os testes passaram.' },
  bancada: { run: /Executar testes/, hint: 'Pedir dica', fix: 'Aplicar correção (demo)', done: 'Todos os testes passaram' },
  oficina: { run: /^Testar/, hint: 'Pedir dica ao Zolack', fix: 'Reordenar (demonstração)', done: 'Conserto aprovado' },
};

for (const [id, f] of Object.entries(FLOW)) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => bad(`${id}: erro de página ${e.message}`));
  try {
    await page.goto(`${BASE}?c=${id}#p=${id}&d=desktop&m=home`);
    const stage = page.locator('#dl-stage');
    await stage.getByRole('button', { name: /Retomar|Reabrir/ }).first().click();
    await stage.getByRole('button', { name: f.run }).click();
    await stage.getByText('2 de 3 testes passaram').first().waitFor({ timeout: 15000 });
    await stage.getByRole('button', { name: f.hint }).click();
    await stage.getByText('caso mais específico', { exact: false }).first().waitFor();
    // corrige editando de verdade: desfaz a ordem trocando o código pelo botão de demonstração
    await stage.getByRole('button', { name: f.fix }).click();
    await stage.getByRole('button', { name: f.run }).click();
    await stage.getByText(f.done).first().waitFor({ timeout: 15000 });
    await stage.getByText(/\+15 XP/i).first().waitFor();
    ok(`${id}: retomar, executar, erro, dica, corrigir e progresso`);
  } catch (e) { bad(`${id}: fluxo ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}

// Edição real no editor (sem o botão de demonstração): troca a ordem das linhas digitando.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?e=1#p=oficina&d=desktop&m=resume`);
  const stage = page.locator('#dl-stage');
  await stage.locator('.cm-content').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type("const n = Number(require('fs').readFileSync(0, 'utf8').trim());\nfor (let i = 1; i <= n; i++) console.log(i % 15 === 0 ? 'FizzBuzz' : i % 3 === 0 ? 'Fizz' : i % 5 === 0 ? 'Buzz' : i);");
  await stage.getByRole('button', { name: /^Testar/ }).click();
  await stage.getByText('Conserto aprovado').waitFor({ timeout: 15000 }).then(() => ok('solução alternativa digitada é aceita (execução real no navegador)'), () => bad('solução alternativa não foi aceita'));
  await stage.locator('.cm-content').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('consol.log(1)');
  await stage.getByRole('button', { name: /^Testar/ }).click();
  await stage.getByText(/ReferenceError/).first().waitFor({ timeout: 15000 }).then(() => ok('erro de execução explicado em linguagem simples'), () => bad('erro de execução sem explicação'));
  await ctx.close();
}

// Celular da Bancada: "Abrir linha" troca para o código e posiciona o cursor sem recriar o editor.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'pt-BR', hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?m=1#p=bancada&d=mobile&m=error&full=1`);
  await page.getByRole('tab', { name: /Saída/ }).waitFor();
  await page.getByText('2 de 3 testes passaram').waitFor({ timeout: 15000 });
  await page.getByRole('tab', { name: /Código/ }).click();
  await page.locator('.cm-content').click({ position: { x: 40, y: 10 } });
  await page.keyboard.type('// nota ');
  await page.getByRole('tab', { name: /Saída/ }).click();
  await page.getByRole('button', { name: /Abrir linha 5 no código/ }).click();
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const sel = window.getSelection();
    const line = sel?.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('.cm-line');
    const lines = [...document.querySelectorAll('.cm-line')];
    return { focused: document.activeElement?.classList.contains('cm-content'), line: lines.indexOf(line) + 1, kept: document.body.innerText.includes('// nota') };
  });
  info.focused && info.line === 5 && info.kept ? ok('celular: erro leva à linha 5 com foco no editor e a edição anterior preservada') : bad('celular: salto para linha ' + JSON.stringify(info));
  await ctx.close();
}

// Acessibilidade: shell + três propostas, desktop e celular, momento de erro e de dica.
for (const d of ['desktop', 'mobile']) {
  for (const p of ['manual', 'bancada', 'oficina']) {
    for (const m of ['home', 'hint']) {
      const ctx = await browser.newContext({ viewport: d === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, locale: 'pt-BR' });
      const page = await ctx.newPage();
      await page.goto(`${BASE}?a=${p}${m}${d}#p=${p}&d=desktop&m=${m}&full=1`);
      await page.waitForTimeout(m === 'home' ? 400 : 1500);
      await page.addScriptTag({ content: axe });
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length}: ${x.nodes[0].target.join(' ')})`));
      v.length ? bad(`axe ${p}/${m}/${d}: ${v.join('; ')}`) : ok(`axe ${p}/${m}/${d}`);
      await ctx.close();
    }
  }
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?shell=1#p=manual&d=both&m=home`);
  await page.keyboard.press('Tab');
  const skip = await page.evaluate(() => document.activeElement?.textContent);
  skip?.includes('Pular') ? ok('teclado: primeiro Tab foca "Pular para a prévia"') : bad('primeiro Tab: ' + skip);
  await page.addScriptTag({ content: axe });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length}: ${x.nodes[0].target.join(' ')})`));
  v.length ? bad('axe shell lado a lado: ' + v.join('; ')) : ok('axe shell lado a lado');
  await ctx.close();
}
await browser.close();
console.log(failures ? `\n${failures} falha(s)` : '\nTudo certo');
process.exit(failures ? 1 : 0);
