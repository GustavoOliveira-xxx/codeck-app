// Capturas comparáveis do laboratório de design -> docs/design-lab-v2/*.png
// Uso: BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-shots.mjs  (precisa de python3 com Pillow)
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4181/';
const OUT = resolve(import.meta.dirname, '../../docs/design-lab-v2');
const TMP = mkdtempSync(join(tmpdir(), 'lab3-'));
mkdirSync(OUT, { recursive: true });
const NAMES = { manual: 'Manual de campo', bancada: 'Bancada', oficina: 'Oficina do Zolack', trilha: 'Trilha', terminal: 'Terminal', arcade: 'Arcade' };
const P = Object.keys(NAMES);
const GIF = 'z=1101101';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let seq = 0;

async function shot(hash, device, wait = 2200, scale = 2) {
  const ctx = await browser.newContext({ viewport: device === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 820 }, deviceScaleFactor: scale, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?s=${Math.random().toString(36).slice(2)}#${hash}&full=1`);
  await page.waitForTimeout(wait);
  await page.addStyleTag({ content: '.fc-fab{display:none!important}' });
  const f = join(TMP, `s${seq++}.png`);
  await page.screenshot({ path: f });
  await ctx.close();
  return f;
}

function compose(out, title, cells, cols) {
  execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw, ImageFont
out, title, cols = sys.argv[1], sys.argv[2], int(sys.argv[3])
cells = json.loads(sys.argv[4])
ims = [Image.open(c['file']).convert('RGB') for c in cells]
w, h = ims[0].size
pad, head, cap = 40, 110, 70
rows = (len(ims) + cols - 1) // cols
W = cols * w + (cols + 1) * pad
H = head + rows * (h + cap) + (rows + 1) * pad
img = Image.new('RGB', (W, H), (11, 8, 16))
d = ImageDraw.Draw(img)
def font(sz):
    try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', sz)
    except Exception: return ImageFont.load_default()
d.text((pad, 34), title, fill=(241, 236, 248), font=font(44))
for i, (im, c) in enumerate(zip(ims, cells)):
    x = pad + (i % cols) * (w + pad); y = head + pad + (i // cols) * (h + cap + pad)
    d.text((x, y), c['label'], fill=(255, 211, 106), font=font(32))
    img.paste(im, (x, y + cap))
img.save(out, optimize=True)
`, out, title, String(cols), JSON.stringify(cells)]);
  console.log('✓ ' + out);
}

const sets = [
  { file: 'interfaces-aprender.png', title: 'Seis interfaces, tela Aprender (ofensiva, estado de hoje e Continuar juntos)', hash: (p) => `p=${p}&m=home&s=pendente&${GIF}&bg=nenhum` },
  { file: 'interfaces-erro.png', title: 'Erro: o olhar vai para a parte corrigível e Tentar de novo fica à mão', hash: (p) => `p=${p}&m=error&s=primeira&${GIF}&bg=nenhum` },
  { file: 'interfaces-conclusao.png', title: 'Aula concluída: XP, progresso e o contador passando de 18 para 19', hash: (p) => `p=${p}&m=done&s=primeira&${GIF}&bg=nenhum`, wait: 3400 },
  { file: 'interfaces-pb.png', title: 'Preto e branco: as seis direções continuam distinguíveis', hash: (p) => `p=${p}&m=error&s=primeira&${GIF}&bg=nenhum&bw=1`, gray: true },
];
for (const s of sets) {
  const cells = [];
  for (const p of P) cells.push({ file: await shot(s.hash(p), 'mobile', s.wait), label: NAMES[p] });
  if (s.gray) execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image, ImageOps\nfor f in sys.argv[1:]: ImageOps.grayscale(Image.open(f)).save(f)', ...cells.map((c) => c.file)]);
  compose(join(OUT, s.file), s.title, cells, 3);
}

// Combinações prontas: aplica cada uma no estúdio e captura a moldura do celular.
{
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 2000 }, deviceScaleFactor: 2, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?s=p#tab=estudio&d=mobile`);
  const cells = [];
  for (const [name, scene] of [['Foco no estudo', 'Aprender'], ['Duolingo total', 'Erro'], ['Hacker noturno', 'Erro'], ['Fliperama', 'Ofensiva'], ['Oficina do Zolack', 'Dica'], ['Bancada serena', 'Erro'], ['Brasa', 'Ofensiva'], ['Mínimo e acessível', 'Erro']]) {
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await page.locator('.sp3-steps').getByRole('button', { name: new RegExp(scene) }).click();
    await page.waitForTimeout(scene === 'Ofensiva' ? 2600 : 1800);
    const f = join(TMP, `s${seq++}.png`);
    await page.locator('.lab-frame-mobile .lab-viewport').screenshot({ path: f });
    cells.push({ file: f, label: `${name} · ${scene}` });
  }
  compose(join(OUT, 'combinacoes-prontas.png'), 'Combinações prontas (interface, paleta, botões, fundo animado, animações e Zolack)', cells, 4);
  await ctx.close();
}

// Raio compilador na aula: o Zolack dispara da lente e o código se conserta.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?s=r#p=manual&m=correct&s=primeira&z=1102101&bg=nenhum&full=1`);
  await page.addStyleTag({ content: '.fc-fab{display:none!important}' });
  await page.locator('.zo .z3d[data-status="ready"]').waitFor({ timeout: 30000 });
  const cells = [];
  let last = 0;
  for (const [t, label] of [[900, 'Mira'], [1500, 'Carrega a lente'], [1950, 'Dispara'], [2400, 'Código consertado'], [3100, 'Bug corrigido']]) {
    await page.waitForTimeout(t - last); last = t;
    const f = join(TMP, `s${seq++}.png`);
    await page.screenshot({ path: f });
    cells.push({ file: f, label });
  }
  compose(join(OUT, 'raio-na-aula.png'), 'Raio compilador: o acerto vira um conserto ao vivo no código', cells, 5);
  await ctx.close();
}

// Abas do lab.
for (const [tab, file, h] of [['estudio', 'aba-estudio.png', 1100], ['animacoes', 'aba-animacoes.png', 1500], ['ofensiva', 'aba-ofensiva.png', 1300]]) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: h }, deviceScaleFactor: 1, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?s=t#tab=${tab}&d=both`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(OUT, file) });
  console.log('✓ ' + join(OUT, file));
  await ctx.close();
}
await browser.close();
