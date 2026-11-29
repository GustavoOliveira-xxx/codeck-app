// Capturas comparáveis do laboratório de design 2 -> docs/design-lab-v2/*.png
// Uso: BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-shots.mjs  (precisa de python3 com Pillow)
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4181/';
const OUT = resolve(import.meta.dirname, '../../docs/design-lab-v2');
const TMP = mkdtempSync(join(tmpdir(), 'lab2-'));
mkdirSync(OUT, { recursive: true });
const NAMES = { manual: 'Manual de campo', bancada: 'Bancada de programação', oficina: 'Oficina do Zolack' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function shot(hash, device, file, wait = 2200) {
  const ctx = await browser.newContext({ viewport: device === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 820 }, deviceScaleFactor: 2, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?s=${Math.random().toString(36).slice(2)}#${hash}&full=1`);
  await page.waitForTimeout(wait);
  // O botão flutuante do lab não faz parte da proposta.
  await page.addStyleTag({ content: '.fc-fab{display:none!important}' });
  const f = join(TMP, file);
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
def font(sz, bold=True):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try: return ImageFont.truetype(p, sz)
        except Exception: pass
    return ImageFont.load_default()
d.text((pad, 34), title, fill=(241, 236, 248), font=font(44))
for i, (im, c) in enumerate(zip(ims, cells)):
    x = pad + (i % cols) * (w + pad); y = head + pad + (i // cols) * (h + cap + pad)
    d.text((x, y), c['label'], fill=(255, 211, 106), font=font(34))
    img.paste(im, (x, y + cap))
img.save(out, optimize=True)
`, out, title, String(cols), JSON.stringify(cells)]);
  console.log('✓ ' + out);
}

const P = ['manual', 'bancada', 'oficina'];
const sets = [
  { file: 'comparar-aprender-celular.png', title: 'Aprender no celular: contador, ícone, estado de hoje e Continuar aula juntos', device: 'mobile', hash: (p) => `p=${p}&m=home&s=pendente&z=gif` },
  { file: 'comparar-erro-celular.png', title: 'Erro no celular: o olhar vai para a parte corrigível e Tentar de novo fica à mão', device: 'mobile', hash: (p) => `p=${p}&m=error&s=primeira&z=gif` },
  { file: 'comparar-dica-celular.png', title: 'Dica no celular (na Oficina, a pista aparece no visor do Zolack)', device: 'mobile', hash: (p) => `p=${p}&m=hint&s=primeira&z=gif` },
  { file: 'comparar-ofensiva-celular.png', title: 'Aula concluída: o contador passa de 18 para 19 neste instante', device: 'mobile', hash: (p) => `p=${p}&m=done&s=primeira&z=gif`, wait: 3200 },
  { file: 'comparar-erro-pb.png', title: 'Preto e branco: as três direções continuam distinguíveis', device: 'mobile', hash: (p) => `p=${p}&m=error&s=primeira&z=gif&bw=1` },
  { file: 'comparar-erro-desktop.png', title: 'Erro no desktop', device: 'desktop', hash: (p) => `p=${p}&m=error&s=primeira&z=gif`, cols: 1 },
  { file: 'comparar-dica-desktop.png', title: 'Dica no desktop (Oficina com o Zolack em 3D apontando)', device: 'desktop', hash: (p) => `p=${p}&m=hint&s=primeira&z=3d`, cols: 1, wait: 5000 },
];
for (const s of sets) {
  const cells = [];
  for (const p of P) cells.push({ file: await shot(s.hash(p), s.device, `${s.file}-${p}.png`, s.wait), label: NAMES[p] });
  if (s.file.includes('-pb')) execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image, ImageOps\nfor f in sys.argv[1:]: ImageOps.grayscale(Image.open(f)).save(f)', ...cells.map((c) => c.file)]);
  compose(join(OUT, s.file), s.title, cells, s.cols || 3);
}
// Marco de 30 dias com o Zolack 3D em cena, e o mesmo momento com GIF.
{
  const a = await shot('p=oficina&m=done&s=marco&z=3d', 'mobile', 'marco-3d.png', 3600);
  const b = await shot('p=oficina&m=done&s=marco&z=gif', 'mobile', 'marco-gif.png', 3000);
  compose(join(OUT, 'marco-3d-e-gif.png'), 'Marco de 30 dias: Zolack 3D e GIF', [{ file: a, label: 'Zolack 3D em cena' }, { file: b, label: 'GIF comemorando' }], 2);
}
await browser.close();
