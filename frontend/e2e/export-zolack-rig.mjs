// Gera assets/brand/Zolack-articulado.glb a partir de assets/brand/Zolack.glb (precisa do Vite em 127.0.0.1:5173).
// Uso: cd frontend && npx vite --port 5173 & node e2e/export-zolack-rig.mjs
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const base = process.env.LAB_URL || 'http://127.0.0.1:5173';
const src = resolve(import.meta.dirname, '../../assets/brand/Zolack.glb');
const out = resolve(import.meta.dirname, '../../assets/brand/Zolack-articulado.glb');
const b = await chromium.launch();
const p = await b.newPage();
await p.route('**/__zolack-original.glb', (r) => r.fulfill({ path: src, contentType: 'model/gltf-binary' }));
await p.goto(`${base}/design-lab-v2.html#full=1`);
const b64 = await p.evaluate(async () => (await import('/src/design-lab-v2/zolack/exportRig.ts')).exportRig('/__zolack-original.glb'));
writeFileSync(out, Buffer.from(b64, 'base64'));
console.log(`${out}: ${(Buffer.from(b64, 'base64').length / 1048576).toFixed(2)} MB`);
await b.close();
