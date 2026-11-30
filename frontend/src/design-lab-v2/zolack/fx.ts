import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, EdgesGeometry, Group,
  IcosahedronGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Plane, PlaneGeometry,
  Points, PointsMaterial, Quaternion, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3, type Material, type Scene,
} from 'three';
import type { FxChannel, Prop } from './clipData';
import type { Rig } from './rig';

/**
 * Efeitos de programação do Zolack 3D. Cada cena declara os objetos que usa (`props`) e os canais `fx` da pose
 * controlam o que aparece: raio da lente, painel holográfico com o código da aula, teclado holográfico, trechos de
 * código orbitando, carimbo, escudo da ofensiva, bug voador, teletransporte por varredura e chaves `{ }` voando.
 */
type FxValues = Partial<Record<FxChannel, number>>;

export const CODE = [
  '<!DOCTYPE html>', '<html lang="pt-BR">', '  <head>', '    <meta charset="utf-8">', '  </head>', '  <body>',
  '    <title>Receitas</title>', '    <h1>Receitas da vó</h1>', '  </body>', '</html>',
];
const FIXED = ['<!DOCTYPE html>', '<html lang="pt-BR">', '  <head>', '    <meta charset="utf-8">', '    <title>Receitas</title>', '  </head>', '  <body>', '    <h1>Receitas da vó</h1>', '  </body>', '</html>'];
const BUG_LINE = 6; // índice 0 da linha 7

function canvasTex(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return { c, g: c.getContext('2d')!, t };
}

function glowTexture(inner: string, outer = 'rgba(0,0,0,0)') {
  const { g, t, c } = canvasTex(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  t.needsUpdate = true;
  return t;
}

function textSprite(text: string, color: string, bg: string | null, font = '900 64px Nunito, sans-serif', pad = 28) {
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width + pad * 2), h = 112;
  const { g, t } = canvasTex(w, h);
  g.font = font;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  if (bg) {
    g.fillStyle = bg;
    const r = 26;
    g.beginPath(); g.roundRect(4, 8, w - 8, h - 16, r); g.fill();
    g.lineWidth = 5; g.strokeStyle = color; g.stroke();
  }
  g.shadowColor = color; g.shadowBlur = 18;
  g.fillStyle = color;
  g.fillText(text, w / 2, h / 2 + 2);
  t.needsUpdate = true;
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.set((w / h) * 0.6, 0.6, 1);
  return s;
}

const tmpA = new Vector3(), tmpB = new Vector3(), tmpC = new Vector3(), UP = new Vector3(0, 1, 0), q = new Quaternion();

/** Painel holográfico com o código da aula. Desenha a linha com erro, a varredura, a região marcada e o conserto. */
class CodePanel {
  group = new Group();
  private tex = canvasTex(640, 460);
  private mesh: Mesh;
  private frame: LineSegments;
  private last = '';
  readonly W = 2.3; readonly H = 1.65;
  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(this.W, this.H), new MeshBasicMaterial({ map: this.tex.t, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false }));
    this.frame = new LineSegments(new EdgesGeometry(new PlaneGeometry(this.W + 0.06, this.H + 0.06)), new LineBasicMaterial({ color: 0x9fe7ff, transparent: true, toneMapped: false }));
    this.group.add(this.mesh, this.frame);
    this.group.position.set(3.55, 3.3, 1.2);
    this.group.rotation.y = -0.55;
  }
  /** Ponto do mundo no meio da linha `i` (0 a 9), na superfície do painel. */
  linePoint(i: number, out: Vector3) {
    const top = 112, lh = 32.5;
    const y = top + i * lh + lh / 2;
    out.set(-this.W / 2 + (280 / 640) * this.W, this.H / 2 - (y / 460) * this.H, 0.01);
    return this.group.localToWorld(out);
  }
  update(v: FxValues, time: number) {
    const holo = v.holo ?? 0, fix = v.fix ?? 0, scan = v.scan ?? 0, mark = v.mark ?? 0, impact = v.impact ?? 0;
    this.group.visible = holo > 0.01;
    if (!this.group.visible) return;
    const flicker = 0.92 + Math.sin(time * 40) * 0.04;
    (this.mesh.material as MeshBasicMaterial).opacity = holo * flicker;
    (this.frame.material as LineBasicMaterial).opacity = holo;
    this.group.scale.setScalar(0.85 + holo * 0.15);
    const key = `${fix > 0.5}|${scan.toFixed(3)}|${mark > 0.5}|${impact > 0.5}|${Math.floor(time * 6) % 2}`;
    if (key === this.last) return;
    this.last = key;
    const { g, c, t } = this.tex;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(8, 26, 34, 0.78)';
    g.beginPath(); g.roundRect(0, 0, c.width, c.height, 22); g.fill();
    g.fillStyle = 'rgba(111, 227, 255, 0.10)';
    for (let y = 0; y < c.height; y += 4) g.fillRect(0, y, c.width, 1);
    g.fillStyle = '#6fe3ff';
    g.font = '700 26px "JetBrains Mono", monospace';
    g.fillText('receitas.html', 28, 50);
    g.fillStyle = fix > 0.5 ? '#8af2b8' : '#ff9b9b';
    g.font = '700 22px "JetBrains Mono", monospace';
    g.textAlign = 'right';
    g.fillText(fix > 0.5 ? 'validador: OK' : 'validador: 1 erro', c.width - 28, 50);
    g.textAlign = 'left';
    const lines = fix > 0.5 ? FIXED : CODE;
    const top = 112, lh = 32.5;
    if (mark > 0.5 && fix <= 0.5) {
      g.strokeStyle = '#ffd36a'; g.lineWidth = 4;
      g.strokeRect(14, top + 5 * lh - 2, c.width - 28, 4 * lh + 4);
      g.fillStyle = 'rgba(255, 211, 106, 0.12)';
      g.fillRect(14, top + 5 * lh - 2, c.width - 28, 4 * lh + 4);
    }
    lines.forEach((l, i) => {
      const y = top + i * lh;
      const bug = fix <= 0.5 && i === BUG_LINE && mark < 0.5 && scan === 0;
      const fixed = fix > 0.5 && i === 4;
      if (bug) { g.fillStyle = impact > 0.5 ? 'rgba(255, 240, 200, 0.55)' : 'rgba(255, 90, 90, 0.28)'; g.fillRect(14, y, c.width - 28, lh); }
      if (fixed) { g.fillStyle = 'rgba(80, 230, 150, 0.28)'; g.fillRect(14, y, c.width - 28, lh); }
      g.fillStyle = '#7f95a0';
      g.font = '400 20px "JetBrains Mono", monospace';
      g.fillText(String(i + 1).padStart(2, ' '), 26, y + 23);
      g.fillStyle = bug ? '#ffd0d0' : fixed ? '#bfffd9' : '#d9f6ff';
      g.font = '500 22px "JetBrains Mono", monospace';
      g.fillText(l, 70, y + 23);
      if (bug) {
        // Sublinhado ondulado, como num editor.
        g.strokeStyle = '#ff6b6b'; g.lineWidth = 2.5; g.beginPath();
        for (let x = 110; x < 380; x += 6) g.lineTo(x, y + lh - 4 + (x % 12 ? 3 : -1));
        g.stroke();
      }
    });
    if (scan > 0 && fix <= 0.5) {
      const y = top + scan * lh * 10;
      const grad = g.createLinearGradient(0, y - 30, 0, y + 6);
      grad.addColorStop(0, 'rgba(111, 227, 255, 0)');
      grad.addColorStop(1, 'rgba(111, 227, 255, 0.55)');
      g.fillStyle = grad; g.fillRect(14, y - 30, c.width - 28, 36);
      g.fillStyle = '#bff4ff'; g.fillRect(14, y + 4, c.width - 28, 3);
    }
    t.needsUpdate = true;
  }
  dispose() { this.tex.t.dispose(); }
}

/** Partículas simples com vida, velocidade e gravidade. */
class Sparks {
  points: Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  constructor(private n: number, color: number, size = 0.08) {
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.points = new Points(geo, new PointsMaterial({ color, size, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.points.frustumCulled = false;
  }
  emit(at: Vector3, count: number, speed = 2.5, spread = 1) {
    let made = 0;
    for (let i = 0; i < this.n && made < count; i++) {
      if (this.life[i] > 0) continue;
      this.life[i] = 0.5 + Math.random() * 0.5;
      this.pos.set([at.x, at.y, at.z], i * 3);
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.3) * Math.PI * spread;
      this.vel.set([Math.cos(a) * Math.cos(b) * speed, Math.sin(b) * speed + 1, Math.sin(a) * Math.cos(b) * speed], i * 3);
      made++;
    }
  }
  update(dt: number) {
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -100; continue; }
      alive++;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 6 * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
    }
    (this.points.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    this.points.visible = alive > 0;
  }
  clear() { this.life.fill(0); }
}

const GLYPHS = ['{ }', '</>', ';', '=>', '( )', '[ ]', '#', '&&', '++', '</>'];

export class ZolackFx {
  private root = new Group();
  private panel?: CodePanel;
  private beamCore?: Mesh; private beamGlow?: Mesh; private impactSprite?: Sprite; private muzzle?: Sprite;
  private chargePts?: Points; private chargeSeeds?: Float32Array;
  private keyboard?: { mesh: Mesh; tex: ReturnType<typeof canvasTex>; last: number };
  private snippets: Sprite[] = [];
  private stampSprite?: Sprite;
  private shield?: Group;
  private ring?: Mesh; private revealBeam?: Mesh; private clip?: Plane;
  private bugGroup?: Group; private wings: Mesh[] = [];
  private orbit?: Group;
  private sparks = new Sparks(160, 0xffe7a3, 0.09);
  private greens = new Sparks(80, 0x8af2b8, 0.1);
  private glyphs: { s: Sprite; v: Vector3; life: number; spin: number }[] = [];
  private prev: FxValues = {};
  private external: boolean;
  /** Último ponto de mira do raio, no mundo (para o modo com alvo externo). */
  readonly lensWorld = new Vector3();
  readonly beamTarget = new Vector3();

  constructor(private scene: Scene, private rig: Rig, props: Prop[], private model: Object3D, opts: { externalTarget?: boolean; stamp?: string } = {}) {
    this.external = !!opts.externalTarget;
    scene.add(this.root);
    this.root.add(this.sparks.points, this.greens.points);
    const has = (p: Prop) => props.includes(p);
    if (has('panel') && !opts.externalTarget) { this.panel = new CodePanel(); this.root.add(this.panel.group); }
    if (has('beam')) {
      const core = new MeshBasicMaterial({ color: 0xfff4d6, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      const glow = new MeshBasicMaterial({ color: 0xff3d6e, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      this.beamCore = new Mesh(new CylinderGeometry(0.035, 0.035, 1, 10, 1, true), core);
      this.beamGlow = new Mesh(new CylinderGeometry(0.13, 0.13, 1, 16, 1, true), glow);
      this.impactSprite = new Sprite(new SpriteMaterial({ map: glowTexture('rgba(255,210,120,0.9)'), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.root.add(this.beamGlow, this.beamCore, this.impactSprite);
      if (opts.externalTarget) { this.beamCore.visible = false; this.beamGlow.visible = false; this.impactSprite.visible = false; }
    }
    if (has('charge') || has('beam')) {
      this.muzzle = new Sprite(new SpriteMaterial({ map: glowTexture('rgba(255,60,110,0.85)'), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.root.add(this.muzzle);
    }
    if (has('charge')) {
      const n = 90;
      this.chargeSeeds = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) this.chargeSeeds.set([Math.random() * Math.PI * 2, Math.random() * 2 - 1, Math.random()], i * 3);
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
      this.chargePts = new Points(geo, new PointsMaterial({ color: 0xff7aa8, size: 0.07, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.chargePts.frustumCulled = false;
      this.root.add(this.chargePts);
    }
    if (has('keyboard')) {
      const tex = canvasTex(512, 180);
      const mesh = new Mesh(new PlaneGeometry(2.4, 0.84), new MeshBasicMaterial({ map: tex.t, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false }));
      mesh.position.set(0, 1.95, 1.55);
      mesh.rotation.x = -1.15;
      this.keyboard = { mesh, tex, last: -1 };
      this.root.add(mesh);
    }
    if (has('snippets')) {
      ['if (aula.ok)', 'xp += 15;', 'streak++', '<head>', 'return true;'].forEach((txt, i) => {
        const s = textSprite(txt, i % 2 ? '#ffd36a' : '#9fe7ff', 'rgba(10,22,30,0.75)', '600 46px "JetBrains Mono", monospace', 24);
        s.scale.multiplyScalar(0.85);
        s.userData.i = i;
        this.snippets.push(s);
        this.root.add(s);
      });
    }
    if (has('stamp')) {
      this.stampSprite = textSprite(opts.stamp || 'OK', '#8af2b8', 'rgba(6,34,20,0.85)');
      this.stampSprite.position.set(0.4, 5.55, 0.6);
      this.root.add(this.stampSprite);
    }
    if (has('shield')) {
      const g = new Group();
      const ico = new IcosahedronGeometry(2.55, 1);
      const lines = new LineSegments(new EdgesGeometry(ico), new LineBasicMaterial({ color: 0x9cc2ff, transparent: true, toneMapped: false }));
      const fill = new Mesh(new SphereGeometry(2.5, 32, 20), new MeshBasicMaterial({ color: 0x6f9cff, transparent: true, opacity: 0.12, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }));
      const emblem = textSprite('PROTEÇÃO', '#cfe0ff', 'rgba(16,28,56,0.8)', '900 54px Nunito, sans-serif');
      emblem.position.set(0, 2.9, 2.6);
      emblem.scale.multiplyScalar(0.9);
      g.add(lines, fill, emblem);
      g.position.set(0, 2.35, 0);
      this.shield = g;
      this.root.add(g);
    }
    if (has('reveal')) {
      this.clip = new Plane(new Vector3(0, -1, 0), 100);
      model.traverse((o: any) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: Material) => { m.clippingPlanes = [this.clip!]; }); });
      this.ring = new Mesh(new TorusGeometry(1.45, 0.03, 8, 64), new MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, blending: AdditiveBlending, toneMapped: false }));
      this.ring.rotation.x = Math.PI / 2;
      this.revealBeam = new Mesh(new CylinderGeometry(1.5, 1.5, 9, 32, 1, true), new MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: 0.08, blending: AdditiveBlending, side: DoubleSide, depthWrite: false, toneMapped: false }));
      this.revealBeam.position.y = 4.5;
      this.root.add(this.ring, this.revealBeam);
    }
    if (has('bug')) {
      const g = new Group();
      const shell = new MeshStandardMaterial({ color: 0xc8204f, metalness: 0.5, roughness: 0.3, emissive: new Color(0x3a0010) });
      const dark = new MeshStandardMaterial({ color: 0x1a1020, metalness: 0.3, roughness: 0.6 });
      const body = new Mesh(new SphereGeometry(0.2, 18, 12), shell); body.scale.set(1, 0.8, 1.35);
      const head = new Mesh(new SphereGeometry(0.11, 14, 10), dark); head.position.set(0, 0.02, 0.27);
      const eyeM = new MeshBasicMaterial({ color: 0x8af2b8, toneMapped: false });
      const e1 = new Mesh(new SphereGeometry(0.03, 8, 6), eyeM); e1.position.set(0.05, 0.06, 0.35);
      const e2 = e1.clone(); e2.position.x = -0.05;
      const stripe = new Mesh(new CylinderGeometry(0.005, 0.005, 0.5, 4), dark); stripe.rotation.x = Math.PI / 2; stripe.position.y = 0.16;
      g.add(body, head, e1, e2, stripe);
      const wingM = new MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.45, side: DoubleSide, depthWrite: false });
      for (const s of [-1, 1]) {
        const w = new Mesh(new PlaneGeometry(0.34, 0.16), wingM);
        w.geometry.translate(0.17, 0, 0);
        w.position.set(0.06 * s, 0.14, 0.02);
        w.rotation.y = s < 0 ? Math.PI : 0;
        this.wings.push(w);
        g.add(w);
      }
      for (let i = 0; i < 6; i++) {
        const leg = new Mesh(new CylinderGeometry(0.008, 0.008, 0.18, 4), dark);
        leg.position.set((i < 3 ? 1 : -1) * 0.18, -0.1, (i % 3 - 1) * 0.12);
        leg.rotation.z = (i < 3 ? -1 : 1) * 0.9;
        g.add(leg);
      }
      this.bugGroup = g;
      this.root.add(g);
    }
    if (has('braces') || has('orbit')) {
      const o = new Group();
      ['{ }', '</>', ';', '=>'].forEach((txt, i) => {
        const s = textSprite(txt, i % 2 ? '#ffd36a' : '#b69cff', null, '900 72px "JetBrains Mono", monospace', 16);
        s.userData.a = (i / 4) * Math.PI * 2;
        o.add(s);
      });
      o.position.set(0, 3.0, 0);
      o.visible = false;
      this.orbit = o;
      this.root.add(o);
    }
  }

  /** Atualiza os efeitos. `t` é o tempo da cena; `dt` o passo real (partículas). */
  update(v: FxValues, t: number, dt: number) {
    const rising = (k: FxChannel) => (v[k] ?? 0) > 0.5 && (this.prev[k] ?? 0) <= 0.5;
    this.rig.joints.lens.getWorldPosition(this.lensWorld);
    this.rig.joints.neck.getWorldQuaternion(q);
    tmpC.set(0, 0, 0.12).applyQuaternion(q);
    this.lensWorld.add(tmpC);

    this.panel?.update(v, t);

    // Alvo do raio: a linha com erro, ou a linha da varredura.
    if (this.panel) {
      const scan = v.scan ?? 0;
      this.panel.linePoint(scan > 0 ? Math.min(9, scan * 10) : BUG_LINE, this.beamTarget);
    } else {
      // Sem painel: o raio segue para a frente e para a direita (o app desenha o resto até a linha na tela).
      tmpA.set(0.9, -0.15, 1).normalize().applyQuaternion(q);
      this.beamTarget.copy(this.lensWorld).addScaledVector(tmpA, 3);
    }
    const beam = v.beam ?? 0;
    if (this.beamCore && this.beamGlow) {
      const on = beam > 0.01 && !this.external;
      tmpA.copy(this.beamTarget).sub(this.lensWorld);
      const len = tmpA.length() * Math.min(1, beam * 1.05);
      const dir = tmpA.normalize();
      const flick = 0.75 + Math.sin(t * 70) * 0.15 + Math.random() * 0.1;
      for (const m of [this.beamCore, this.beamGlow]) {
        m.visible = on;
        m.scale.set(1, Math.max(0.001, len), 1);
        m.quaternion.setFromUnitVectors(UP, dir);
        m.position.copy(this.lensWorld).addScaledVector(dir, len / 2);
      }
      const scanMode = (v.scan ?? 0) > 0;
      this.beamCore.scale.x = this.beamCore.scale.z = (scanMode ? 0.5 : 1) * flick;
      this.beamGlow.scale.x = this.beamGlow.scale.z = (scanMode ? 0.6 : 1) * (0.8 + flick * 0.4);
      (this.beamGlow.material as MeshBasicMaterial).color.set(scanMode ? 0x6fe3ff : 0xff3d6e);
      (this.beamGlow.material as MeshBasicMaterial).opacity = 0.4 * Math.min(1, beam * 1.5);
      (this.beamCore.material as MeshBasicMaterial).opacity = Math.min(1, beam * 1.5);
    }
    if (this.impactSprite) {
      const imp = v.impact ?? 0;
      this.impactSprite.visible = imp > 0.02 && !!this.panel;
      this.impactSprite.position.copy(this.beamTarget);
      this.impactSprite.scale.setScalar(0.4 + imp * (0.9 + Math.sin(t * 50) * 0.15));
      if (imp > 0.3 && this.panel && Math.random() < 0.7) this.sparks.emit(this.beamTarget, 4, 3, 1.4);
    }
    if (this.muzzle) {
      const c = Math.max(v.charge ?? 0, beam);
      this.muzzle.visible = c > 0.02;
      this.muzzle.position.copy(this.lensWorld);
      this.muzzle.scale.setScalar(0.25 + c * 0.7 + Math.sin(t * 30) * 0.05 * c);
    }
    if (this.chargePts && this.chargeSeeds) {
      const c = v.charge ?? 0;
      this.chargePts.visible = c > 0.02;
      if (this.chargePts.visible) {
        const arr = (this.chargePts.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
        const n = arr.length / 3;
        for (let i = 0; i < n; i++) {
          const a = this.chargeSeeds[i * 3], h = this.chargeSeeds[i * 3 + 1], ph = this.chargeSeeds[i * 3 + 2];
          const k = (t * 1.6 + ph) % 1; // vai de fora para dentro
          const r = (1 - k) * 1.6;
          arr[i * 3] = this.lensWorld.x + Math.cos(a + k * 4) * r;
          arr[i * 3 + 1] = this.lensWorld.y + h * r * 0.6;
          arr[i * 3 + 2] = this.lensWorld.z + Math.sin(a + k * 4) * r;
        }
        (this.chargePts.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
        (this.chargePts.material as PointsMaterial).opacity = c;
      }
    }
    if (this.keyboard) {
      const holo = v.holo ?? 0, typeOn = (v.type ?? 0) > 0.3;
      const { mesh, tex } = this.keyboard;
      mesh.visible = holo > 0.01;
      (mesh.material as MeshBasicMaterial).opacity = holo;
      const step = typeOn ? Math.floor(t * 14) : -2;
      if (mesh.visible && step !== this.keyboard.last) {
        this.keyboard.last = step;
        const { g, c, t: tx } = tex;
        g.clearRect(0, 0, c.width, c.height);
        g.fillStyle = 'rgba(10, 30, 40, 0.7)'; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 18); g.fill();
        g.strokeStyle = '#6fe3ff'; g.lineWidth = 3; g.stroke();
        const cols = 12, rows = 4, kw = (c.width - 30) / cols, kh = (c.height - 30) / rows;
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
          const lit = typeOn && ((k * 7 + r * 3 + step * 5) % 11 === 0);
          g.fillStyle = lit ? 'rgba(255, 211, 106, 0.95)' : 'rgba(111, 227, 255, 0.22)';
          g.beginPath(); g.roundRect(15 + k * kw + 3, 15 + r * kh + 3, kw - 6, kh - 6, 6); g.fill();
        }
        tx.needsUpdate = true;
      }
    }
    this.snippets.forEach((s) => {
      const holo = v.holo ?? 0, i = s.userData.i as number;
      s.visible = holo > 0.01;
      const a = t * 0.6 + i * 1.25;
      const rise = ((t * 0.35 + i * 0.2) % 1);
      s.position.set(Math.cos(a) * 2.2, 3.2 + rise * 2.2, 0.6 + Math.sin(a) * 1.2);
      (s.material as SpriteMaterial).opacity = holo * Math.sin(rise * Math.PI);
    });
    if (this.stampSprite) {
      const st = v.stamp ?? 0;
      this.stampSprite.visible = st > 0.01;
      const base = this.stampSprite.userData.base ?? (this.stampSprite.userData.base = this.stampSprite.scale.clone());
      this.stampSprite.scale.copy(base).multiplyScalar(Math.max(0.01, st) * 1.6);
      (this.stampSprite.material as SpriteMaterial).opacity = Math.min(1, st * 1.2);
      this.stampSprite.material.rotation = (1 - Math.min(1, st)) * -0.4 - 0.08;
    }
    if (this.shield) {
      const sh = v.shield ?? 0;
      this.shield.visible = sh > 0.01;
      this.shield.scale.setScalar(Math.max(0.01, sh));
      this.shield.rotation.y = t * 0.4;
      this.shield.children.forEach((c: any) => { if (c.material) c.material.opacity = (c.isSprite ? 1 : c.isLineSegments ? 0.85 : 0.12) * Math.min(1, sh); });
    }
    if (this.clip && this.ring && this.revealBeam) {
      const r = v.reveal ?? 1;
      const lift = this.rig.joints.root.position.y;
      const h = -0.05 + r * 5.0 + lift;
      this.clip.constant = r >= 0.999 ? 100 : h;
      this.ring.visible = r > 0.001 && r < 0.999;
      this.ring.position.y = h;
      this.revealBeam.visible = r < 0.999;
      (this.revealBeam.material as MeshBasicMaterial).opacity = 0.1 * (1 - r) + 0.03;
    }
    if (this.bugGroup) {
      const b = v.bug ?? 0, caught = (v.catch ?? 0) > 0.5;
      this.bugGroup.visible = !caught;
      // Voa da direita para o espaço entre as mãos, com zigue-zague de inseto.
      const x = 3.4 * (1 - b), y = 3.35 - b * 0.4 + Math.sin(t * 9) * 0.12 * (1 - b), z = 1.6 + Math.sin(t * 5) * 0.4 * (1 - b) + b * 0.2;
      this.bugGroup.position.set(x + Math.sin(t * 13) * 0.05, y, z);
      this.bugGroup.rotation.y = -Math.PI / 2 + Math.sin(t * 3) * 0.4;
      this.wings.forEach((w, i) => { w.rotation.z = Math.sin(t * 60 + i * Math.PI) * 0.7; });
      if (rising('catch')) { tmpB.set(0, 3.0, 1.8); this.greens.emit(tmpB, 50, 2.2, 1.6); }
    }
    if (this.orbit) {
      const on = (v.orbit ?? 0) > 0.01;
      this.orbit.visible = on;
      this.orbit.children.forEach((s: any, i) => {
        const a = s.userData.a + t * 1.4;
        s.position.set(Math.cos(a) * 2.3, Math.sin(t * 2 + i) * 0.4 + 1, Math.sin(a) * 2.3);
        s.material.opacity = v.orbit ?? 0;
      });
    }
    if (rising('burst')) this.burst();
    // Chaves e símbolos voando.
    for (const gph of this.glyphs) {
      if (gph.life <= 0) continue;
      gph.life -= dt;
      gph.v.y -= 3.5 * dt;
      gph.s.position.addScaledVector(gph.v, dt);
      gph.s.material.rotation += gph.spin * dt;
      (gph.s.material as SpriteMaterial).opacity = Math.min(1, gph.life * 1.5);
      gph.s.visible = gph.life > 0;
    }
    this.sparks.update(dt);
    this.greens.update(dt);
    this.prev = { ...v };
  }

  /** Explosão de símbolos de código e faíscas douradas. */
  burst() {
    tmpB.set(0, 3.6, 0.6);
    this.sparks.emit(tmpB, 70, 4, 1.5);
    for (let i = 0; i < 16; i++) {
      let g = this.glyphs.find((x) => x.life <= 0);
      if (!g) {
        const s = textSprite(GLYPHS[i % GLYPHS.length], i % 3 === 0 ? '#ffd36a' : i % 3 === 1 ? '#b69cff' : '#9fe7ff', null, '900 72px "JetBrains Mono", monospace', 16);
        s.scale.multiplyScalar(0.7);
        this.root.add(s);
        g = { s, v: new Vector3(), life: 0, spin: 0 };
        this.glyphs.push(g);
      }
      const a = (i / 16) * Math.PI * 2;
      g.s.position.copy(tmpB);
      g.v.set(Math.cos(a) * (2 + Math.random() * 2), 3 + Math.random() * 3, Math.sin(a) * 1.5 + 1);
      g.life = 1.4 + Math.random() * 0.6;
      g.spin = (Math.random() - 0.5) * 6;
      g.s.visible = true;
    }
  }

  /** Há partículas ou símbolos ainda em movimento. */
  busy() { return this.sparks.points.visible || this.greens.points.visible || this.glyphs.some((g) => g.life > 0); }

  /** Volta tudo ao início (ao repetir a cena ou arrastar para trás). */
  reset() {
    this.sparks.clear(); this.greens.clear();
    this.glyphs.forEach((g) => { g.life = 0; g.s.visible = false; });
    this.prev = {};
  }

  dispose() {
    this.panel?.dispose();
    this.keyboard?.tex.t.dispose();
    this.scene.remove(this.root);
    this.root.traverse((o: any) => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
    if (this.clip) this.model.traverse((o: any) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: Material) => { m.clippingPlanes = null; }); });
  }
}
