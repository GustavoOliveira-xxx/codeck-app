// Capturas comparáveis do laboratório de design: mesma aula e mesmo momento nas três propostas.
// Uso: BASE_URL=http://127.0.0.1:4180/ OUT=<pasta> node e2e/design-lab-shots.mjs [momentos...]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4180/';
const OUT = process.env.OUT || 'design-lab-shots';
const moments = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'resume', 'error', 'hint', 'done'];
const proposals = ['manual', 'bancada', 'oficina'];
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const targets = [
  { name: 'desktop', ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  { name: 'celular', ctx: { ...devices['iPhone 13'] } },
];
for (const t of targets) {
  const ctx = await browser.newContext({ ...t.ctx, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERRO', e.message));
  for (const p of proposals) {
    for (const m of moments) {
      await page.goto(`${BASE}?v=${p}-${m}#p=${p}&d=desktop&m=${m}&full=1`);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(m === 'home' || m === 'resume' ? 300 : 1800);
      const file = `${OUT}/${m}-${p}-${t.name}.png`;
      await page.screenshot({ path: file, fullPage: false });
      console.log('ok', file);
    }
  }
  await ctx.close();
}
await browser.close();
