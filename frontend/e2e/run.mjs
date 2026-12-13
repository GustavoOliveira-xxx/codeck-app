import { chromium, devices } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS || '';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const course = (id) => JSON.parse(readFileSync(resolve(root, `content/courses/${id}.json`), 'utf8'));
const allLessons = (c) => c.modules.flatMap((m) => m.units.flatMap((u) => u.lessons));
const PASS = '✓', FAIL = '✗';
const results = [];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

async function step(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t0 }); console.log(`${PASS} ${name}`); }
  catch (e) { results.push({ name, ok: false, error: String(e.message || e).split('\n')[0] }); console.log(`${FAIL} ${name}: ${String(e.message || e).split('\n')[0]}`); }
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const text = (t, lang = 'pt-BR') => (typeof t === 'string' ? t : t?.[lang] ?? t?.['pt-BR']);

async function answer(page, ex, { correct = true } = {}) {
  const box = page.locator('section[aria-labelledby^="ex-"]').last();
  switch (ex.type) {
    case 'multiple_choice': {
      let i = ex.options.findIndex((o) => o.id === ex.answer);
      if (!correct) i = (i + 1) % ex.options.length;
      await box.locator('.ex-options .opt').nth(i).click();
      break;
    }
    case 'true_false': await box.locator('.ex-options .opt').nth((ex.answer === correct) ? 0 : 1).click(); break;
    case 'fill_blank': {
      const inputs = box.locator('input[type=text]');
      for (let i = 0; i < ex.blanks.length; i++) await inputs.nth(i).fill(correct ? ex.blanks[i].accept[0] : 'zzz');
      break;
    }
    case 'output': await box.locator('textarea').fill(correct ? ex.accept[0] : 'zzz'); break;
    case 'debug': {
      await box.locator('.ln-btn').nth(ex.bugLine - 1).click();
      await box.locator('.ex-options .opt').nth(ex.options.findIndex((o) => o.id === ex.answer)).click();
      break;
    }
    case 'match': {
      const right = Object.fromEntries(ex.right.map((r) => [r.id, text(r.text)]));
      const selects = box.locator('select');
      for (let i = 0; i < ex.left.length; i++) await selects.nth(i).selectOption({ label: right[ex.answer[ex.left[i].id]] });
      break;
    }
    case 'flowchart': {
      const opt = Object.fromEntries(ex.options.map((o) => [o.id, text(o.text)]));
      const slots = ex.nodes.filter((n) => n.slot);
      const selects = box.locator('select');
      for (let i = 0; i < slots.length; i++) await selects.nth(i).selectOption({ label: opt[ex.answer[slots[i].id]] });
      break;
    }
    case 'order': {
      const byText = Object.fromEntries(ex.items.map((it) => [text(it.text).trim(), it.id]));
      for (let target = 0; target < ex.answer.length; target++) {
        const lis = box.locator('.order-list li');
        const n = await lis.count();
        const ids = [];
        for (let k = 0; k < n; k++) {
          const raw = (await lis.nth(k).locator('pre, span[style]').first().innerText()).trim();
          ids.push(byText[raw]);
        }
        let pos = ids.indexOf(ex.answer[target]);
        while (pos > target) { await lis.nth(pos).getByRole('button', { name: /cima|up/i }).click(); pos--; }
      }
      break;
    }
    default: throw new Error('tipo sem automação: ' + ex.type);
  }
  await box.getByRole('button', { name: /^(Verificar|Check)$/ }).click();
  await box.locator('.feedback').waitFor();
}

async function nextBtn(page) { await page.locator('section[aria-labelledby^="ex-"] .btn.gold').last().click(); }

const browser = await chromium.launch();
const stamp = Date.now().toString(36);
const email = `e2e-${stamp}@example.com`;
const password = 'senha-e2e-segura-123';
const html = course('html');
const first = allLessons(html)[0];

const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(e.message));

await step('Página de apresentação com Zolack, link de pular conteúdo e botões de conta', async () => {
  await page.goto(BASE + '/');
  await page.getByRole('heading', { level: 1, name: /Compile/ }).waitFor();
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement?.className);
  if (!String(focused).includes('pular')) throw new Error('primeiro Tab não foca o link de pular: ' + focused);
  if (!(await page.locator('img[alt*="Zolack"]').count())) throw new Error('Zolack ausente');
  for (const [nome, rota] of [['Entrar', '/entrar'], ['Criar conta grátis', '/cadastro'], ['Experimentar uma aula sem conta', '/aulas/html-estrutura']]) {
    const href = await page.getByRole('link', { name: nome, exact: true }).first().getAttribute('href');
    if (href !== rota) throw new Error(`${nome} aponta para ${href}`);
  }
  await shot(page, '01-landing-desktop');
});

async function answerCurrent(page, lesson) {
  const id = (await page.locator('section[aria-labelledby^="ex-"]').last().getAttribute('aria-labelledby')).slice(3);
  const ex = lesson.exercises.flatMap((e) => [e, e.alternative].filter(Boolean)).find((e) => e.id === id);
  await answer(page, ex);
  return ex;
}

await step('Visitante erra, vê a correção e segue a aula (sem tentar de novo)', async () => {
  await page.goto(BASE + '/aulas/html-estrutura');
  await page.getByRole('button', { name: 'Começar exercícios' }).click();
  const ex0 = first.exercises[0];
  await answer(page, ex0, { correct: false });
  await page.locator('.feedback.bad').waitFor();
  await page.getByText('Resposta esperada', { exact: false }).first().waitFor();
  if (await page.getByRole('button', { name: 'Tentar de novo' }).count()) throw new Error('ainda oferece tentar de novo');
  await shot(page, '02-feedback-erro');
  await nextBtn(page);
  await answer(page, first.exercises[1]);
  await page.locator('.feedback.ok').waitFor();
});

await step('Cadastro com consentimento e verificação por e-mail (caixa de saída local)', async () => {
  await page.goto(BASE + '/cadastro');
  await page.getByLabel('Nome de exibição').fill('Estudante E2E');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByLabel('Tenho 18 anos ou mais').check();
  await page.getByRole('checkbox', { name: /Li e aceito/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByRole('heading', { name: 'Confira seu e-mail' }).waitFor();
  const outbox = await (await page.request.get(BASE + '/api/dev/outbox')).json();
  const msg = outbox.find((m) => m.to === email);
  const token = msg.body.match(/token=([A-Za-z0-9_-]+)/)[1];
  await page.goto(`${BASE}/verificar-email?token=${token}`);
  await page.waitForURL(/boas-vindas/);
});

await step('Onboarding (começar do zero) e progresso anônimo adotado pela conta', async () => {
  await page.getByLabel('Estou começando').check();
  await page.getByLabel('Seu objetivo principal').selectOption('career');
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.waitForURL(/catalogo/);
  const r = await (await page.request.get(BASE + '/api/lessons/html-estrutura')).json();
  if (!r.seenExercises.includes(first.exercises[0].id) || !r.solvedExercises.includes(first.exercises[1].id)) throw new Error('tentativa anônima não foi adotada');
});

await step('Catálogo com 11 tecnologias e disponibilidade por idioma', async () => {
  await page.goto(BASE + '/catalogo');
  await page.getByRole('heading', { name: 'Catálogo' }).waitFor();
  const n = await page.locator('main .card h2').count();
  if (n < 11) throw new Error('cursos no catálogo: ' + n);
  await shot(page, '03-catalogo');
});

await step('Seguir HTML e Java (vários cursos ao mesmo tempo)', async () => {
  for (const id of ['html', 'java']) {
    await page.goto(`${BASE}/cursos/${id}`);
    await page.getByRole('heading', { name: 'Módulos' }).waitFor();
    if (await page.getByRole('button', { name: 'Seguir curso' }).count()) await page.getByRole('button', { name: 'Seguir curso' }).click();
    await page.getByRole('button', { name: 'Deixar de seguir' }).waitFor();
  }
  await shot(page, '04-curso-java');
});

await step('Retomar e concluir a aula html-estrutura com XP, ofensiva e conquista', async () => {
  await page.goto(BASE + '/aprender');
  await page.getByText('Você parou no meio desta aula.').waitFor();
  await page.getByRole('link', { name: /Continuar aula|Retomar/ }).click();
  await page.getByText('Você parou aqui').waitFor();
  await page.getByRole('button', { name: /Continuar aula|Começar exercícios/ }).click();
  const answered = [];
  for (let i = 0; i < first.exercises.length - 1; i++) {
    if (i === first.exercises.length - 2) await page.getByText('Erro anterior').waitFor();
    answered.push((await answerCurrent(page, first)).id);
    await page.locator('.feedback.ok').last().waitFor();
    await nextBtn(page);
  }
  if (answered.includes(first.exercises[1].id)) throw new Error('exercício já acertado voltou');
  if (answered[answered.length - 1] !== first.exercises[0].id) throw new Error('o erro não voltou no fim: ' + answered.join(','));
  await page.getByText('Aula concluída!').waitFor();
  await page.getByText(/\+15 XP/).waitFor();
  await page.getByText(/Dia garantido\. 1 dia\./).waitFor({ timeout: 8000 });
  await page.getByText(/Primeira aula/).waitFor();
  await shot(page, '05-aula-concluida');
});

await step('Painel mostra XP, ofensiva e próxima aula recomendada', async () => {
  await page.goto(BASE + '/aprender');
  await page.locator('.stat', { hasText: 'XP total' }).getByText('15', { exact: true }).waitFor();
  await page.getByRole('button', { name: /^Ofensiva: 1 dia\. Hoje garantido/ }).waitFor();
  await page.getByRole('button', { name: /^Ofensiva: 1 dia/ }).click();
  await page.getByRole('dialog', { name: '1 dia seguido' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByText('Próxima aula do seu percurso.').waitFor();
  await shot(page, '06-aprender');
});

await step('Reenvio do mesmo evento não duplica XP (idempotência)', async () => {
  const before = (await (await page.request.get(BASE + '/api/me/rewards')).json()).totalXp;
  const csrf = (await ctx.cookies()).find((c) => c.name === 'codeck_csrf').value;
  const body = { clientEventId: 'e2e-dup-' + stamp, exerciseId: first.exercises[1].id, answer: null };
  const ex = first.exercises[1];
  body.answer = ex.type === 'multiple_choice' ? ex.answer : ex.type === 'true_false' ? ex.answer : ex.type === 'fill_blank' ? ex.blanks.map((b) => b.accept[0]) : ex.type === 'output' ? ex.accept[0] : ex.answer;
  for (let i = 0; i < 3; i++) {
    const r = await page.request.post(BASE + '/api/lessons/html-estrutura/attempts', { data: body, headers: { 'X-CSRF-Token': csrf } });
    if (!r.ok()) throw new Error('status ' + r.status());
  }
  const after = (await (await page.request.get(BASE + '/api/me/rewards')).json()).totalXp;
  if (after !== before) throw new Error(`XP mudou de ${before} para ${after}`);
});

await step('Praticar: sessão de treino de 3 minutos', async () => {
  await page.goto(BASE + '/praticar/treinar');
  await page.getByLabel('3 min').check();
  await page.getByRole('button', { name: 'Começar sessão' }).click();
  await page.getByText(/Exercício 1 de/).waitFor();
  await shot(page, '07-treino');
});

await step('Laboratório: JavaScript no navegador e Python no executor isolado', async () => {
  await page.goto(BASE + '/laboratorio');
  await page.getByRole('button', { name: 'Executar' }).click();
  await page.locator('pre.output').filter({ hasText: 'Olá, Ana!' }).waitFor({ timeout: 15000 });
  await page.getByLabel('Linguagem').selectOption('python');
  await page.getByRole('button', { name: 'Executar' }).click();
  await page.locator('pre.output').filter({ hasText: 'Olá, CodeCK!' }).waitFor({ timeout: 60000 });
  await shot(page, '08-laboratorio');
});

await step('Diagnóstico pulável e retomável', async () => {
  await page.goto(BASE + '/diagnostico');
  await page.getByRole('button', { name: 'Começar diagnóstico' }).click();
  await page.getByText('Questão 1 de 8').waitFor();
  await page.getByRole('button', { name: 'Pular por agora' }).click();
  await page.waitForURL(/aprender/);
  await page.goto(BASE + '/diagnostico');
  await page.getByRole('button', { name: 'Retomar diagnóstico' }).click();
  await page.getByText(/Questão 1 de 8/).waitFor();
});

await step('Preferências: idioma inglês aplicado à interface e conteúdo', async () => {
  await page.goto(BASE + '/perfil');
  await page.getByRole('tab', { name: 'Preferências' }).click();
  await page.getByLabel('Idioma da interface').selectOption('en');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('tab', { name: 'Preferences' }).waitFor();
  await page.goto(BASE + '/cursos/html');
  await page.getByRole('heading', { name: 'Modules' }).waitFor();
  await page.getByText('Structure of an HTML document').first().waitFor();
  await shot(page, '09-ingles');
  await page.goto(BASE + '/perfil');
  await page.getByRole('tab', { name: 'Preferences' }).click();
  await page.getByLabel('Interface language').selectOption('pt-BR');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('tab', { name: 'Preferências' }).waitFor();
});

await step('Offline: aula em cache funciona sem rede e sincroniza ao voltar', async () => {
  const next = allLessons(html)[1];
  await page.goto(BASE + `/aulas/${next.id}`);
  await page.getByRole('button', { name: 'Começar exercícios' }).waitFor();
  await page.goto(BASE + '/aprender');
  await page.getByRole('link', { name: 'Começar' }).first().waitFor();
  await ctx.setOffline(true);
  await page.evaluate((id) => { history.pushState({}, '', `/aulas/${id}`); dispatchEvent(new PopStateEvent('popstate')); }, next.id);
  await page.getByText('offline', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Começar exercícios' }).click();
  await answer(page, next.exercises[0]);
  await page.getByText('Corrigido offline. Será confirmado ao sincronizar.').waitFor();
  await page.getByText(/aguardando sincronização/).waitFor();
  await shot(page, '10-offline');
  await ctx.setOffline(false);
  await page.evaluate(() => dispatchEvent(new Event('online')));
  let synced = false;
  for (let i = 0; i < 30 && !synced; i++) {
    const r = await (await page.request.get(BASE + `/api/lessons/${next.id}`)).json();
    synced = r.solvedExercises.includes(next.exercises[0].id);
    if (!synced) await page.waitForTimeout(500);
  }
  if (!synced) throw new Error('tentativa offline não chegou ao servidor');
  await page.waitForFunction(() => !/aguardando sincronização|Sincronizando/.test(document.body.innerText), null, { timeout: 15000 });
});

await step('Loja demo: cupom, checkout de teste aprovado e matrícula fictícia', async () => {
  await page.goto(BASE + '/demo');
  await page.getByText(/SIMULAÇÃO/).first().waitFor();
  await page.getByRole('button', { name: 'Adicionar' }).first().click();
  await page.getByPlaceholder('Cupom').fill('CK10');
  await page.getByRole('button', { name: 'Aplicar' }).click();
  await page.getByText(/Desconto: R\$\s*[1-9]/).waitFor();
  await page.getByRole('button', { name: 'Finalizar compra (teste)' }).click();
  await page.getByRole('heading', { name: 'Checkout de teste' }).waitFor();
  await page.getByRole('button', { name: 'Pagar (teste)' }).click();
  await page.getByRole('status').filter({ hasText: 'PAID' }).waitFor();
  await page.getByText(/Matrícula fictícia: ACTIVE/).waitFor();
  await shot(page, '11-demo-pago');
});

await step('Loja demo: cartão recusado e nova tentativa disponível', async () => {
  await page.goto(BASE + '/demo');
  await page.getByRole('button', { name: 'Adicionar' }).nth(1).click();
  await page.getByRole('button', { name: 'Finalizar compra (teste)' }).click();
  await page.getByLabel('Número do cartão de teste').fill('4000 0000 0000 0002');
  await page.getByRole('button', { name: 'Pagar (teste)' }).click();
  await page.getByRole('status').filter({ hasText: 'FAILED' }).waitFor();
  await page.getByRole('button', { name: 'Tentar pagar de novo' }).waitFor();
});

await step('Isolamento: estudante não acessa administração nem painel comercial', async () => {
  const a = await page.request.get(BASE + '/api/admin/metrics');
  const b = await page.request.get(BASE + '/api/demo/admin');
  if (a.status() !== 403 || b.status() !== 403) throw new Error(`status ${a.status()} / ${b.status()}`);
});

await step('Logout descarta o cache local da conta', async () => {
  await page.goto(BASE + '/perfil');
  await page.getByRole('button', { name: 'Sair' }).click();
  await page.waitForURL(BASE + '/');
  const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  if (dbs.some((n) => n?.startsWith('codeck-'))) throw new Error('banco local ainda existe: ' + dbs);
});
await ctx.close();

const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' });
const p2 = await ctx2.newPage();
await step('Administrador: indicadores, validação e prévia de conteúdo', async () => {
  await p2.goto(BASE + '/entrar');
  await p2.getByLabel('E-mail').fill('admin@codeck.local');
  await p2.getByLabel('Senha').fill(process.env.SEED_PASSWORD || 'codeck-dev-123');
  await p2.getByRole('button', { name: 'Entrar' }).click();
  await p2.waitForURL(/aprender|boas-vindas/);
  await p2.goto(BASE + '/admin');
  await p2.getByRole('button', { name: /^java\s*COURSE/ }).click();
  await p2.getByRole('button', { name: 'Validar' }).first().click();
  await p2.getByText('Validação sem erros').waitFor();
  await p2.getByRole('button', { name: 'Prévia' }).first().click();
  await p2.getByRole('region', { name: 'Prévia' }).waitFor();
  await p2.getByRole('tab', { name: 'Indicadores' }).click();
  await p2.getByText('Aulas concluídas').waitFor();
  await shot(p2, '12-admin');
});

await step('Operador comercial reembolsa um pedido pago', async () => {
  await p2.goto(BASE + '/demo/painel');
  await p2.locator('td', { hasText: 'PAID' }).first().locator('xpath=..').getByRole('link').click();
  await p2.getByRole('button', { name: 'Reembolsar' }).click();
  await p2.getByRole('status').filter({ hasText: 'REFUNDED' }).waitFor();
  await shot(p2, '13-reembolso');
});
await ctx2.close();

const mctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
const mp = await mctx.newPage();
await step('Celular: landing, aula e navegação inferior com alvos de toque adequados', async () => {
  await mp.goto(BASE + '/');
  await shot(mp, '14-mobile-landing');
  await mp.goto(BASE + '/aulas/html-estrutura');
  await mp.getByRole('button', { name: 'Começar exercícios' }).click();
  await mp.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))));
  await shot(mp, '15-mobile-aula');
  const small = await mp.evaluate(() => [...document.querySelectorAll('button, a.btn, .opt')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 40; }).length);
  if (small > 0) throw new Error(`${small} alvos de toque menores que 40px`);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error('rolagem horizontal na página');
});
await mctx.close();

const rctx = await browser.newContext({ reducedMotion: 'reduce', locale: 'pt-BR' });
const rp = await rctx.newPage();
await step('prefers-reduced-motion usa o quadro parado do próprio GIF do Zolack', async () => {
  // A raiz agora é a página de apresentação estática; o Zolack acenando do app fica na verificação de e-mail,
  // mantida em espera aqui para a imagem não sumir antes da conferência.
  await rp.route('**/api/auth/verify-email', () => {});
  await rp.goto(BASE + '/verificar-email?token=e2e');
  const img = rp.locator('img[alt*="Zolack"]').first();
  await img.evaluate((i) => i.complete || new Promise((r) => i.addEventListener('load', r, { once: true })));
  const src = await img.evaluate((i) => i.currentSrc || i.src);
  if (!/\/zolack\/acenar-parado\.png$/.test(new URL(src).pathname)) throw new Error('src=' + src);
  await rp.unroute('**/api/auth/verify-email');
  // e a apresentação, com movimento reduzido, não roda a abertura
  await rp.goto(BASE + '/');
  if (await rp.locator('html.com-intro .intro').isVisible()) throw new Error('abertura com movimento reduzido');
});
await rctx.close();
await browser.close();

if (consoleErrors.length) console.log('Erros de página:', consoleErrors.slice(0, 5));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} cenários E2E passaram.`);
process.exit(failed.length ? 1 : 0);
