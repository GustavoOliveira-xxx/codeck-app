// Mesma conta em dois aparelhos: cadastro e login, retomada no celular do que começou no PC, conclusão da aula,
// XP, ofensiva, e estudo offline no celular sincronizado e visto no PC.
// Uso: BASE_URL=http://127.0.0.1:5173 node e2e/devices.mjs   (ou a URL publicada: BASE_URL=https://codeck.onrender.com)
// Na hospedagem sem confirmação de e-mail a conta entra direto; localmente usa a caixa de saída de desenvolvimento.
import { chromium, devices } from 'playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const html = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../content/courses/html.json'), 'utf8'));
const lessons = html.modules.flatMap((m) => m.units.flatMap((u) => u.lessons));
const [first, second] = lessons;
const text = (t) => (typeof t === 'string' ? t : t['pt-BR']);
const email = `aparelhos-${Date.now().toString(36)}@example.com`;
const password = 'senha-aparelhos-123';
let failures = 0;
const ok = (m) => console.log('✓ ' + m);
const bad = (m) => { failures++; console.log('✗ ' + m); };
async function step(name, fn) { try { await fn(); ok(name); } catch (e) { bad(`${name}: ${String(e.message).split('\n')[0]}`); } }

const box = (page) => page.locator('section[aria-labelledby^="ex-"]').last();
async function answer(page, ex) {
  const b = box(page);
  if (ex.type === 'multiple_choice') await b.locator('.ex-options .opt').nth(ex.options.findIndex((o) => o.id === ex.answer)).click();
  else if (ex.type === 'true_false') await b.locator('.ex-options .opt').nth(ex.answer ? 0 : 1).click();
  else if (ex.type === 'match') { const right = Object.fromEntries(ex.right.map((r) => [r.id, text(r.text)])); const s = b.locator('select'); for (let i = 0; i < ex.left.length; i++) await s.nth(i).selectOption({ label: right[ex.answer[ex.left[i].id]] }); }
  else if (ex.type === 'fill_blank') { const inp = b.locator('input[type=text]'); for (let i = 0; i < ex.blanks.length; i++) await inp.nth(i).fill(ex.blanks[i].accept[0]); }
  else if (ex.type === 'output') await b.locator('textarea').fill(ex.accept[0]);
  else if (ex.type === 'order') {
    for (let target = 0; target < ex.answer.length; target++) {
      for (let guard = 0; guard < 20; guard++) {
        const items = await b.locator('.order-list li').allInnerTexts();
        const at = items.findIndex((t) => t.includes(text(ex.items.find((x) => x.id === ex.answer[target]).text)));
        if (at <= target) break;
        await b.locator('.order-list li').nth(at).getByRole('button').first().click();
      }
    }
  } else if (ex.type === 'debug') { await b.locator('.ln-btn').nth(ex.bugLine - 1).click(); await b.locator('.ex-options .opt').nth(ex.options.findIndex((o) => o.id === ex.answer)).click(); }
  await b.getByRole('button', { name: /^(Verificar|Executar testes)$/ }).click();
  await b.getByText('Correto!').waitFor();
}
const next = (page) => box(page).locator('.btn.gold').last().click();
// Consulta a API pelo navegador, com os cookies da sessão (o cliente HTTP do Playwright não envia cookies Secure por http).
const apiGet = (page, path) => page.evaluate((u) => fetch(u, { credentials: 'same-origin' }).then((r) => r.json()), path);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pc = await browser.newContext({ viewport: { width: 1280, height: 820 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
const phone = await browser.newContext({ ...devices['iPhone 13'], locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
const p1 = await pc.newPage();
const p2 = await phone.newPage();
for (const p of [p1, p2]) p.on('pageerror', (e) => bad(`erro de página: ${e.message}`));

await step('PC: cadastro e entrada na conta', async () => {
  await p1.goto(BASE + '/cadastro');
  await p1.getByLabel('Nome de exibição').fill('Teste Aparelhos');
  await p1.getByLabel('E-mail').fill(email);
  await p1.getByLabel('Senha', { exact: true }).fill(password);
  await p1.getByLabel('Tenho 18 anos ou mais').check();
  await p1.getByRole('checkbox', { name: /Li e aceito/ }).check();
  await p1.getByRole('button', { name: 'Criar conta' }).click();
  await Promise.race([p1.waitForURL(/aprender|boas-vindas/, { timeout: 20000 }), p1.getByRole('heading', { name: 'Confira seu e-mail' }).waitFor({ timeout: 20000 })]);
  if (!/aprender|boas-vindas/.test(p1.url())) {
    const outbox = await (await p1.request.get(BASE + '/api/dev/outbox')).json();
    const token = outbox.find((m) => m.to === email).body.match(/token=([A-Za-z0-9_-]+)/)[1];
    await p1.goto(`${BASE}/verificar-email?token=${token}`);
    await p1.waitForURL(/boas-vindas/);
  }
});

await step('PC: começa a aula e resolve 2 exercícios', async () => {
  await p1.goto(`${BASE}/aulas/${first.id}`);
  await p1.getByRole('button', { name: 'Começar exercícios' }).click();
  for (const ex of first.exercises.slice(0, 2)) { await answer(p1, ex); await next(p1); }
  await p1.goto(BASE + '/aprender');
});

await step('Celular: login com a mesma conta', async () => {
  await p2.goto(BASE + '/entrar');
  await p2.locator('input[type=email]').fill(email);
  await p2.locator('input[type=password]').first().fill(password);
  await p2.locator('form button.btn').first().click();
  await p2.waitForURL(/aprender|boas-vindas/);
});

await step('Celular: Aprender retoma a aula do PC no exercício 3 de 5', async () => {
  await p2.goto(BASE + '/aprender');
  await p2.getByRole('link', { name: /Continuar aula/ }).click();
  await p2.getByText('Você parou aqui').waitFor();
  const mark = await p2.locator('.reading-mark').innerText();
  if (!mark.includes(`exercício 3 de ${first.exercises.length}`)) throw new Error(`marca de leitura: ${mark}`);
});

// Regra da V1: qualquer tentativa válida garante o dia. O PC já estudou hoje, então a conclusão no celular confirma o dia.
await step('Celular: conclui a aula com XP e a ofensiva de hoje garantida', async () => {
  await p2.getByRole('button', { name: /Continuar aula/ }).click();
  for (const ex of first.exercises.slice(2)) { await answer(p2, ex); await next(p2); }
  await p2.getByText('Aula concluída!').waitFor();
  await p2.getByText(/\+15 XP/).waitFor();
  await p2.getByText(/Hoje já estava garantido\. Continua em 1 dia\.|Dia garantido\. 1 dia\./).waitFor({ timeout: 10000 });
});

await step('PC: vê a aula concluída, XP 15 e ofensiva de 1 dia com hoje garantido', async () => {
  await p1.goto(BASE + '/aprender');
  await p1.locator('.stat', { hasText: 'XP total' }).getByText('15', { exact: true }).waitFor();
  await p1.getByRole('button', { name: /^Ofensiva: 1 dia\. Hoje garantido/ }).waitFor();
  const l = await apiGet(p1, `/api/lessons/${first.id}`);
  if (!l.completed) throw new Error('aula não aparece concluída no PC');
});

await step('Celular offline: estuda a próxima aula do cache e sincroniza ao voltar a rede', async () => {
  await p2.goto(`${BASE}/aulas/${second.id}`);
  await p2.getByRole('button', { name: /Começar exercícios/ }).waitFor();
  await p2.goto(BASE + '/aprender');
  await p2.getByRole('link', { name: /Começar|Continuar aula/ }).first().waitFor();
  await phone.setOffline(true);
  await p2.evaluate((id) => { history.pushState({}, '', `/aulas/${id}`); dispatchEvent(new PopStateEvent('popstate')); }, second.id);
  await p2.getByText('offline', { exact: true }).waitFor();
  await p2.getByRole('button', { name: /Começar exercícios/ }).click();
  await answer(p2, second.exercises[0]);
  await p2.getByText('Corrigido offline. Será confirmado ao sincronizar.').waitFor();
  await phone.setOffline(false);
  await p2.waitForFunction(() => !/aguardando sincronização|Sincronizando/.test(document.body.innerText), null, { timeout: 30000 });
});

await step('PC: recebe o exercício feito offline no celular', async () => {
  let solved = [];
  for (let i = 0; i < 20 && !solved.includes(second.exercises[0].id); i++) {
    solved = (await apiGet(p1, `/api/lessons/${second.id}`)).solvedExercises || [];
    if (!solved.includes(second.exercises[0].id)) await p1.waitForTimeout(1000);
  }
  if (!solved.includes(second.exercises[0].id)) throw new Error('tentativa offline não chegou ao servidor');
});

await browser.close();
console.log(failures ? `\n${failures} falha(s)` : '\nTodos os cenários entre aparelhos passaram');
process.exit(failures ? 1 : 0);
