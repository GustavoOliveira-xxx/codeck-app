// Verificação da PWA no build de produção (vite preview + Service Worker).
// Uso: npm run build && CODECK_PORT=<api> npx vite preview  (em outro terminal)  e  node e2e/pwa.mjs
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: 'pt-BR', serviceWorkers: 'allow' });
const page = await ctx.newPage();
const fail = (m) => { console.log('✗ ' + m); process.exitCode = 1; };
const ok = (m) => console.log('✓ ' + m);

await page.goto(BASE + '/');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
controlled ? ok('Service Worker instalado e controlando a página') : fail('Service Worker não controla a página');
const manifest = await (await page.request.get(BASE + '/manifest.webmanifest')).json();
manifest.icons?.some((i) => i.purpose === 'maskable') && manifest.display === 'standalone' ? ok('Manifesto instalável com ícones da marca') : fail('manifesto incompleto');

if (process.env.REGISTER === '1') {
  // Hospedagem sem contas de exemplo e sem confirmação de e-mail: cria uma conta e entra direto.
  await page.goto(BASE + '/cadastro');
  await page.getByLabel('Nome de exibição').fill('Teste PWA');
  await page.getByLabel('E-mail').fill(`pwa-${Date.now().toString(36)}@example.com`);
  await page.getByLabel('Senha', { exact: true }).fill('senha-pwa-segura-123');
  await page.getByLabel('Tenho 18 anos ou mais').check();
  await page.getByRole('checkbox', { name: /Li e aceito/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
} else {
  await page.goto(BASE + '/entrar');
  await page.getByLabel('E-mail').fill(process.env.LOGIN_EMAIL || 'estudante@codeck.local');
  await page.getByLabel('Senha').fill(process.env.SEED_PASSWORD || 'codeck-dev-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
}
await page.waitForURL(/aprender|boas-vindas/);
await page.goto(BASE + '/aulas/html-estrutura');
await page.getByRole('button', { name: 'Começar exercícios' }).waitFor();
await page.goto(BASE + '/aprender');
await page.waitForLoadState('networkidle');

const caches = await page.evaluate(async () => caches.keys());
caches.length >= 1 && caches.every((k) => k.startsWith('codeck-')) && new Set(caches.map((k) => k.split('-').pop())).size === 1
  ? ok('Caches versionados de uma única versão: ' + caches.join(', ')) : fail('caches: ' + caches);

await ctx.setOffline(true);
await page.reload();
await page.getByText('Você está offline').first().waitFor({ timeout: 10000 }).then(() => ok('Recarga offline abre o app pelo cache do Service Worker'), () => fail('app não abriu offline'));
await page.getByRole('link', { name: /Estrutura de um documento HTML/ }).click().then(async () => {
  await page.getByRole('button', { name: 'Começar exercícios' }).waitFor({ timeout: 10000 });
  ok('Aula armazenada abre offline após recarregar');
}, () => fail('aula armazenada não abriu offline'));
await ctx.setOffline(false);
await browser.close();
