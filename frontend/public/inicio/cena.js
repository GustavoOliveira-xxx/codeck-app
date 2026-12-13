// Arena 3D do CodeCK: um único WebGLRenderer fixo atrás da página.
// Zolack (GLB com animações), chuva de código instanciada, escudo, faíscas, raios e pós-processamento.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { carregarGLB } from './modelos/carregar-glb.js';
import { perfil, criarGovernador, quandoVisivel } from './desempenho.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const LANGS = [
  { cor: '#ff8a3d', t: ['public class', 'void main()', 'System.out', 'int[] xp', 'new Heroi()', '@Override', 'String nome', 'return xp;'] },
  { cor: '#7fb4ff', t: ['#include', 'printf("%d")', 'int main()', 'malloc(n)', 'char *p', 'struct fase', 'for (;;)', 'return 0;'] },
  { cor: '#4dd6ff', t: ['std::cout', '#include <vector>', 'auto x = 0', 'template<T>', 'nullptr', 'namespace ck', 'std::move', 'constexpr'] },
  { cor: '#c77dff', t: ['Console.Write', 'var xp = 0', 'async Task', 'using System;', 'List<int>', '=> x * 2', 'record Fase', 'foreach'] },
  { cor: '#ffd54a', t: ['def run():', 'print(xp)', 'import math', 'lambda x:', 'for i in', 'f"{xp} XP"', 'self.combo', 'range(3)'] },
  { cor: '#f5e663', t: ['console.log', 'const xp', '() => {}', 'await run()', 'let combo', '.map(f)', 'export', 'JSON.parse'] },
  { cor: '#3d9bff', t: ['interface', 'type Id', 'xp: number', 'readonly', 'as const', '<T>()', 'enum Fase', 'string[]'] },
  { cor: '#3dff8b', t: ['SELECT', 'FROM alunos', 'WHERE xp', 'JOIN', 'GROUP BY', 'INSERT', 'ORDER BY', 'COUNT(*)'] },
];

// Configuração visual de cada seção (cores do fundo, efeitos e animação do Zolack)
const SECOES = {
  hero:     { anim: 'aceno',     base: '#1d0a2c', acc: '#a308c8', acc2: '#f5b829', chuva: 0.3, grade: 1 },
  ling:     { anim: 'varredura', base: '#0b0414', acc: '#3dff8b', acc2: '#a308c8', chuva: 1.0,  grade: .6 },
  aprender: { anim: 'pista',     base: '#1b0829', acc: '#f5b829', acc2: '#a308c8', chuva: 0.16, grade: .8 },
  praticar: { anim: 'compilar',  base: '#170624', acc: '#a308c8', acc2: '#3dff8b', chuva: 0.16, grade: .7 },
  lab:      { anim: 'raio',      base: '#03100a', acc: '#3dff8b', acc2: '#4dd6ff', chuva: 0.12, grade: .9, raio: 1 },
  exec:     { anim: 'escudo',    base: '#040a17', acc: '#4dd6ff', acc2: '#a308c8', chuva: 0.06, grade: .8, escudo: 1 },
  prog:     { anim: 'marco',     base: '#190d03', acc: '#f5b829', acc2: '#ff7a1a', chuva: 0.08, grade: .8, marco: 1 },
  final:    { anim: 'deploy',    base: '#260c38', acc: '#a308c8', acc2: '#f5b829', chuva: 0.3,  grade: 1, deploy: 1 },
};

const COR_CIANO = new THREE.Color(0x4dd6ff), COR_VERDE = new THREE.Color(0x3dff8b), COR_OURO = new THREE.Color(0xf5b829);
const amortecer = (a, b, taxa, dt) => a + (b - a) * (1 - Math.exp(-taxa * dt));

// GLB quantizado (meshopt) vira Float32 para poder fundir malhas que nunca se movem entre si
function paraFloat(geo) {
  const g = new THREE.BufferGeometry();
  for (const [nome, at] of Object.entries(geo.attributes)) {
    const n = at.count, k = at.itemSize, arr = new Float32Array(n * k);
    for (let i = 0; i < n; i++) {
      arr[i * k] = at.getX(i); if (k > 1) arr[i * k + 1] = at.getY(i); if (k > 2) arr[i * k + 2] = at.getZ(i); if (k > 3) arr[i * k + 3] = at.getW(i);
    }
    g.setAttribute(nome, new THREE.BufferAttribute(arr, k));
  }
  if (geo.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(geo.index.array), 1));
  return g;
}
// Funde as malhas irmãs de mesmo material (mesmo pai, não animadas): menos chamadas de desenho
function fundirMalhas(raiz, animados) {
  const pais = new Set();
  raiz.traverse((o) => { if (o.isMesh && o.parent) pais.add(o.parent); });
  for (const pai of pais) {
    const grupos = new Map();
    for (const m of pai.children) {
      if (!m.isMesh || m.children.length || animados.has(m.name) || Array.isArray(m.material)) continue;
      const chave = m.material.uuid + '|' + Object.keys(m.geometry.attributes).sort().join(',') + '|' + !!m.geometry.index;
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(m);
    }
    for (const lista of grupos.values()) {
      if (lista.length < 2) continue;
      const geos = lista.map((m) => { m.updateMatrix(); const g = paraFloat(m.geometry); g.applyMatrix4(m.matrix); return g; });
      const unida = mergeGeometries(geos, false);
      if (!unida) continue;
      const nova = new THREE.Mesh(unida, lista[0].material);
      nova.name = lista[0].name + '_fundida';
      lista.forEach((m) => pai.remove(m));
      pai.add(nova);
    }
  }
}

// Celular: junta tudo o que se move junto (mesma junta animada) numa malha com cor por vértice,
// separando só metal e não metal. Malhas com textura ou brilho próprio ficam como estão.
function fundirPorJunta(raiz, animados, planos) {
  raiz.updateMatrixWorld(true);
  const baldes = new Map(), remover = [];
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  raiz.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const mt = o.material;
    if (mt.map || mt.normalMap || mt.emissiveMap || mt.transparent || (mt.emissive && mt.emissive.getHex() !== 0)) return;
    let a = o.parent; while (a && !animados.has(a.name) && a !== raiz) a = a.parent;
    if (!a) a = raiz;
    const metal = (mt.metalness ?? 0) > 0.5;
    const chave = a.uuid + (metal ? 'm' : 'd');
    if (!baldes.has(chave)) baldes.set(chave, { junta: a, metal, geos: [], met: 0, rug: 0 });
    const bd = baldes.get(chave);
    inv.copy(a.matrixWorld).invert(); m.multiplyMatrices(inv, o.matrixWorld);
    const f = paraFloat(o.geometry);
    for (const nome of Object.keys(f.attributes)) if (nome !== 'position' && nome !== 'normal') f.deleteAttribute(nome);
    if (!f.attributes.normal) f.computeVertexNormals();
    f.applyMatrix4(m);
    const n = f.attributes.position.count, cor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cor[i * 3] = mt.color.r; cor[i * 3 + 1] = mt.color.g; cor[i * 3 + 2] = mt.color.b; }
    f.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    bd.geos.push(f); bd.met += mt.metalness ?? 0; bd.rug += mt.roughness ?? 0.5;
    remover.push(o);
  });
  remover.forEach((o) => o.parent.remove(o));
  for (const bd of baldes.values()) {
    const unida = mergeGeometries(bd.geos, false); if (!unida) continue;
    const k = bd.geos.length;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: bd.met / k, roughness: bd.rug / k, clippingPlanes: planos });
    bd.junta.add(new THREE.Mesh(unida, mat));
  }
}

export function criarArena({ canvas, aoProgresso = () => {}, movimentoReduzido = false }) {
  const teste = document.createElement('canvas');
  if (!(teste.getContext('webgl2') || teste.getContext('webgl'))) throw new Error('WebGL indisponível');

  const P = perfil();
  const celular = P.celular;
  const usarPos = P.posProcessamento; // bloom e glitch só no computador que aguenta
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !celular, alpha: false, powerPreference: 'high-performance' });
  const dpr = P.dprInicial;
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x12051c, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  renderer.info.autoReset = false;

  const cena = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  cena.environmentIntensity = 0.55;
  pmrem.dispose();

  const CAMZ = 10, FOV = 35;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, CAMZ);
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  let W = 1, H = 1, wpp = 0.01;

  // ---------- Fundo: gradiente, brilho que segue o Zolack, chão de grade em perspectiva ----------
  const fundoU = {
    uTempo: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uBase: { value: new THREE.Color(SECOES.hero.base) }, uAcc: { value: new THREE.Color(SECOES.hero.acc) }, uAcc2: { value: new THREE.Color(SECOES.hero.acc2) },
    uBrilho: { value: new THREE.Vector2(0.7, 0.5) }, uRolagem: { value: 0 }, uGrade: { value: 1 }, uMouse: { value: new THREE.Vector2() },
  };
  const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: fundoU, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      precision highp float; varying vec2 vUv;
      uniform float uTempo, uRolagem, uGrade; uniform vec2 uRes, uBrilho, uMouse; uniform vec3 uBase, uAcc, uAcc2;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      void main(){
        vec2 uv = vUv; float asp = uRes.x / uRes.y;
        vec3 c = uBase * (0.55 + 0.6 * uv.y);
        vec2 d = (uv - uBrilho) * vec2(asp, 1.0);
        c += uAcc * 0.55 * exp(-dot(d, d) * 3.2);
        c += uAcc2 * 0.12 * exp(-dot(d + vec2(0.25, 0.25), d + vec2(0.25, 0.25)) * 5.0);
        // chão de grade (arena)
        float hz = 0.36 + uMouse.y * 0.015;
        if (uv.y < hz) {
          float py = hz - uv.y;
          float z = 0.35 / py;
          float x = (uv.x - 0.5 - uMouse.x * 0.02) * asp * z;
          vec2 g = vec2(x * 1.6, z * 1.1 + uTempo * 0.35 + uRolagem * 0.0012);
          vec2 f = abs(fract(g) - 0.5) / fwidth(g);
          float linha = 1.0 - min(min(f.x, f.y), 1.0);
          float fade = smoothstep(0.0, 0.16, py) * smoothstep(26.0, 2.0, z);
          c += mix(uAcc, uAcc2, 0.25) * linha * fade * 0.55 * uGrade;
          c += uAcc * 0.18 * smoothstep(0.05, 0.0, py) * uGrade;
        }
        // estrelas de pixel
        vec2 cel = floor(uv * uRes / 3.0);
        float s = h21(cel); float pis = 0.5 + 0.5 * sin(uTempo * 2.0 + s * 40.0);
        c += vec3(0.75, 0.6, 1.0) * step(0.9985, s) * pis * 0.5 * smoothstep(0.3, 0.6, uv.y);
        c *= 0.82 + 0.18 * smoothstep(1.25, 0.2, length((uv - 0.5) * vec2(asp * 0.7, 1.0)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  fundo.frustumCulled = false; fundo.renderOrder = -10;
  cena.add(fundo);

  // ---------- Luzes de recorte roxa e dourada ----------
  cena.add(new THREE.HemisphereLight(0x8a6aa8, 0x12051c, 0.5));
  const chave = new THREE.DirectionalLight(0xfff1e6, 1.1); chave.position.set(1.5, 2, 6); cena.add(chave);
  const recorteRoxo = new THREE.DirectionalLight(0xc04dff, 4.2); recorteRoxo.position.set(-4, 2.5, -3); cena.add(recorteRoxo);
  const recorteOuro = new THREE.DirectionalLight(0xffc24a, 3.4); recorteOuro.position.set(4, 1.2, -2.5); cena.add(recorteOuro);

  // ---------- Grupo do herói ----------
  const heroi = new THREE.Group(); heroi.visible = false; cena.add(heroi);
  const pivo = new THREE.Group(); heroi.add(pivo);
  const raioLuz = new THREE.PointLight(0x7dffd0, 0, 3, 1.5); raioLuz.position.set(0.35, 0.25, 0.55); heroi.add(raioLuz);

  // plataforma de spawn
  const plataforma = new THREE.Group(); plataforma.position.y = -0.5; heroi.add(plataforma);
  const matAnel = (cor, op) => new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const anel1 = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.36, 64), matAnel(0xf5b829, 0.9)); anel1.rotation.x = -Math.PI / 2;
  const anel2 = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.425, 6), matAnel(0xd58cff, 0.8)); anel2.rotation.x = -Math.PI / 2;
  const disco = new THREE.Mesh(new THREE.CircleGeometry(0.33, 48), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCor: { value: new THREE.Color(0xa308c8) }, uI: { value: 0.6 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uCor; uniform float uI; void main(){ float d = length(vUv-.5)*2.; gl_FragColor = vec4(uCor * (1.-d) * uI, 1.); }',
  })); disco.rotation.x = -Math.PI / 2;
  plataforma.add(anel1, anel2, disco);
  // feixe de luz do spawn
  const feixeU = { uI: { value: 0 }, uCor: { value: new THREE.Color(0xd58cff) }, uTempo: { value: 0 } };
  const feixe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.6, 48, 1, true), new THREE.ShaderMaterial({
    uniforms: feixeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float uI, uTempo; uniform vec3 uCor; void main(){ float l = step(0.5, fract(vUv.y*30. - uTempo*3.)); float a = (1.-vUv.y) * (0.55 + 0.45*l) * uI; gl_FragColor = vec4(uCor * a, 1.); }',
  })); feixe.position.y = 0.3; heroi.add(feixe);

  // escudo (campo de força)
  const escudoU = { uI: { value: 0 }, uTempo: { value: 0 }, uCor: { value: new THREE.Color(0x4dd6ff) } };
  const escudo = new THREE.Group(); heroi.add(escudo);
  const bolha = new THREE.Mesh(new THREE.SphereGeometry(0.64, celular ? 32 : 56, celular ? 20 : 32), new THREE.ShaderMaterial({
    uniforms: escudoU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uI, uTempo; uniform vec3 uCor;
      void main(){
        float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.4);
        vec2 q = vec2(atan(vP.z, vP.x) * 4.0, vP.y * 14.0);
        vec2 r = vec2(1., 1.732); vec2 h = r * .5;
        vec2 a = mod(q, r) - h; vec2 b = mod(q - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b;
        float hexa = smoothstep(0.42, 0.5, max(abs(g.x) * .866 + abs(g.y) * .5, abs(g.y)));
        float onda = smoothstep(0.08, 0., abs(fract(vP.y * 1.2 - uTempo * .5) - .5) - .38);
        float a2 = (fr * 1.1 + hexa * (0.18 + fr) * 0.7 + onda * 0.25) * uI;
        gl_FragColor = vec4(uCor * a2, 1.);
      }`,
  }));
  const rede = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.67, 1)), new THREE.LineBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  escudo.add(bolha, rede);

  // faíscas (marco e deploy)
  const NF = Math.max(60, Math.round(280 * P.particulas));
  const fxGeo = new THREE.BufferGeometry();
  const sem = new Float32Array(NF * 4); for (let i = 0; i < sem.length; i++) sem[i] = Math.random();
  fxGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3), 3));
  fxGeo.setAttribute('aSem', new THREE.BufferAttribute(sem, 4));
  const fxU = { uTempo: { value: 0 }, uMarco: { value: 0 }, uDeploy: { value: 0 }, uEsc: { value: 1 }, uPx: { value: dpr } };
  const faiscas = new THREE.Points(fxGeo, new THREE.ShaderMaterial({
    uniforms: fxU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aSem; uniform float uTempo, uMarco, uDeploy, uEsc, uPx; varying float vA; varying vec3 vC;
      void main(){
        float t = uTempo;
        float ang = aSem.x * 6.2832 + t * (0.5 + aSem.y);
        float r = 0.42 + aSem.z * 0.22;
        float y = fract(aSem.w + t * 0.16 * (0.6 + aSem.y)) * 1.25 - 0.55;
        vec3 pm = vec3(cos(ang) * r, y, sin(ang) * r);
        float f = fract(aSem.w + t * (0.35 + aSem.y * 0.5));
        float r2 = 0.12 + aSem.z * 0.95 * f;
        vec3 pd = vec3(cos(ang * 0.3) * r2, -0.5 + f * 2.2, sin(ang * 0.3) * r2 * 0.6);
        vec3 p = mix(pm, pd, uDeploy / max(uMarco + uDeploy, 0.001));
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float tw = 0.55 + 0.45 * sin(t * 6. + aSem.x * 50.);
        vA = (uMarco + uDeploy) * tw * smoothstep(0., .15, fract(aSem.w + t * .16)) ;
        vC = mix(vec3(1., .78, .25), vec3(.85, .35, 1.), step(.6, aSem.y) * uDeploy);
        gl_PointSize = (2.5 + aSem.y * 5.) * uPx * uEsc * 9. / -mv.z;
      }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, d); gl_FragColor = vec4(vC * a * vA * 1.6, 1.); }`,
  }));
  faiscas.frustumCulled = false; heroi.add(faiscas);

  // relâmpago do Laboratório
  const NR = 14;
  const raioGeo = new THREE.BufferGeometry(); raioGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NR * 3), 3));
  const raioMat = new THREE.LineBasicMaterial({ color: 0xc9fff0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const relampago = new THREE.Line(raioGeo, raioMat); relampago.frustumCulled = false; heroi.add(relampago);
  function novoRelampago() {
    const p = raioGeo.attributes.position.array;
    const x0 = (Math.random() - 0.5) * 1.4, y0 = 1.05, x1 = (Math.random() < .5 ? -1 : 1) * (0.28 + Math.random() * 0.1), y1 = 0.12 + Math.random() * 0.2;
    for (let i = 0; i < NR; i++) {
      const k = i / (NR - 1);
      const jit = i === 0 || i === NR - 1 ? 0 : (Math.random() - 0.5) * 0.16;
      p[i * 3] = x0 + (x1 - x0) * k + jit; p[i * 3 + 1] = y0 + (y1 - y0) * k + (Math.random() - .5) * .04; p[i * 3 + 2] = 0.3;
    }
    raioGeo.attributes.position.needsUpdate = true;
  }

  // ---------- Chuva de código instanciada ----------
  const N = Math.max(160, Math.round((1040 * P.particulas) / 16) * 16); // múltiplo de 16 (metade continua múltipla de 8)
  const atlas = (() => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    LANGS.forEach((l, li) => l.t.forEach((tok, ti) => {
      const idx = li * 8 + ti, col = idx % 4, row = Math.floor(idx / 4);
      let fs = 34; g.font = `700 ${fs}px "JetBrains Mono", monospace`;
      while (g.measureText(tok).width > 236 && fs > 14) { fs -= 2; g.font = `700 ${fs}px "JetBrains Mono", monospace`; }
      g.fillText(tok, col * 256 + 10, row * 64 + 33);
    }));
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t;
  })();
  const chuvaGeo = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(1, 0.25);
  chuvaGeo.index = base.index; chuvaGeo.setAttribute('position', base.attributes.position); chuvaGeo.setAttribute('uv', base.attributes.uv);
  const aChuva = new Float32Array(N * 4), aAlvo = new Float32Array(N * 4), aInfo = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const lang = i % 8;
    aChuva.set([Math.random() * 2 - 1, -1 - Math.random() * 9, 0.03 + Math.random() * 0.06, Math.random()], i * 4);
    aInfo.set([lang * 8 + Math.floor(Math.random() * 8), lang, Math.random(), 0.45 + Math.random() * 0.55], i * 4);
  }
  chuvaGeo.setAttribute('aChuva', new THREE.InstancedBufferAttribute(aChuva, 4));
  chuvaGeo.setAttribute('aAlvo', new THREE.InstancedBufferAttribute(aAlvo, 4));
  chuvaGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
  chuvaGeo.instanceCount = N;
  const coresLang = LANGS.map((l) => new THREE.Color(l.cor));
  const chuvaU = { uTempo: { value: 0 }, uMix: { value: 0 }, uOp: { value: 0.4 }, uTan: { value: TAN }, uAsp: { value: 1 }, uCamZ: { value: CAMZ }, uOffY: { value: 0 }, uDens: { value: 0.35 }, uAtlas: { value: atlas }, uCores: { value: coresLang } };
  const chuva = new THREE.Mesh(chuvaGeo, new THREE.ShaderMaterial({
    uniforms: chuvaU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aChuva; attribute vec4 aAlvo; attribute vec4 aInfo;
      uniform float uTempo, uMix, uTan, uAsp, uCamZ, uOffY, uDens; uniform vec3 uCores[8];
      varying vec2 vUv; varying vec3 vCor; varying float vM; varying float vTok; varying float vCab; varying float vVis;
      void main(){
        vVis = max(step(fract(aInfo.z * 7.31 + aInfo.w), uDens), step(0.001, uMix));
        float z = aChuva.y;
        float hh = uTan * (uCamZ - z), hw = hh * uAsp;
        float f = fract(aChuva.w + uTempo * aChuva.z);
        vec3 rp = vec3(aChuva.x * hw * 1.05, hh * (1.15 - 2.3 * f), z);
        float m = clamp(uMix * 1.7 - aInfo.z * 0.7, 0., 1.); m = m * m * (3. - 2. * m);
        vec3 tp = aAlvo.xyz + vec3(0., uOffY, 0.);
        vec3 p = mix(rp, tp, m);
        p.z += sin(m * 3.1416) * 2.2;
        p.x += sin(m * 3.1416) * (aInfo.z - .5) * 1.5;
        float s = mix(aInfo.w * 0.9, aAlvo.w, m);
        vec3 pos = p + vec3(position.x * s, position.y * s, 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.);
        vUv = uv; vCor = uCores[int(aInfo.y)]; vM = m; vTok = aInfo.x;
        vCab = smoothstep(0.75, 1.0, 1.0 - f);
      }`,
    fragmentShader: `uniform sampler2D uAtlas; uniform float uOp, uTempo; varying vec2 vUv; varying vec3 vCor; varying float vM; varying float vTok; varying float vCab; varying float vVis;
      void main(){
        float col = mod(vTok, 4.), row = floor(vTok / 4.);
        vec2 auv = vec2((col + vUv.x) / 4., 1. - (row + 1. - vUv.y) / 16.);
        float a = texture2D(uAtlas, auv).a;
        vec2 e = min(vUv, 1. - vUv) * vec2(4., 1.);
        float caixa = smoothstep(0.0, 0.06, min(e.x, e.y));
        float fundo = caixa * vM * 0.2;
        float brilho = mix(0.75 + vCab * 1.1, 1.25, vM);
        vec3 c = vCor * (a * brilho + fundo);
        gl_FragColor = vec4(c * uOp * vVis, 1.);
      }`,
  }));
  chuva.frustumCulled = false; chuva.renderOrder = -5;
  cena.add(chuva);

  // ---------- Pós-processamento ----------
  const composer = usarPos ? new EffectComposer(renderer) : null;
  composer?.setPixelRatio(dpr);
  composer?.addPass(new RenderPass(cena, camera));
  const bloom = usarPos ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.7) : null;
  if (bloom) composer.addPass(bloom);
  const glitchU = { tDiffuse: { value: null }, uG: { value: 0 }, uTempo: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
  const glitch = new ShaderPass({
    uniforms: glitchU,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uG, uTempo; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 uv = vUv;
        float faixa = floor(uv.y * 36.); float n = h(vec2(faixa, floor(uTempo * 24.)));
        if (n < uG * 0.45) uv.x += (h(vec2(faixa, uTempo)) - .5) * 0.09 * uG;
        float ca = 0.0012 + uG * 0.014 + length(vUv - .5) * 0.0025;
        vec3 c = vec3(texture2D(tDiffuse, uv + vec2(ca, 0.)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(ca, 0.)).b);
        c += (h(vUv * uRes + fract(uTempo)) - .5) * 0.014;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  if (composer) { composer.addPass(glitch); composer.addPass(new OutputPass()); }
  let posAtivo = usarPos, secundarios = true;

  // Governador: 1 = sem bloom, 2 = metade da chuva e das faíscas, 3 = sem pós-processamento nem efeitos secundários
  function aplicarNivel(n) {
    if (bloom) bloom.enabled = n < 1;
    posAtivo = usarPos && n < 3;
    const antes = chuvaGeo.instanceCount; chuvaGeo.instanceCount = n >= 2 ? N / 2 : N; if (antes !== chuvaGeo.instanceCount) montarBlocos();
    fxGeo.setDrawRange(0, n >= 2 ? Math.floor(NF / 2) : NF);
    secundarios = n < 3;
  }
  const gov = criarGovernador(renderer, {
    niveis: 3, aoMudarNivel: aplicarNivel,
    aoMudarDpr: (v) => { if (composer) { composer.setPixelRatio(v); composer.setSize(W, H); } pedir(); },
  });

  // ---------- Estado ----------
  const est = {
    tempo: 0, ultimo: 0, raf: 0, aba: !document.hidden, rodando: false,
    secao: 'hero', mouse: new THREE.Vector2(), mouseS: new THREE.Vector2(), rolagem: scrollY,
    alvo: new THREE.Vector3(0, 0, 0), escala: 1, escalaS: 0, revelado: false, revelando: -1, tTroca: 9,
    glitch: 0, mix: movimentoReduzido ? 1 : 0, ef: { chuva: 0.3, dens: 0.35, escudo: 0, marco: 0, deploy: 0, raio: 0, grade: 1 },
    proxRaio: 0, raioVida: 0,
  };
  const cBase = new THREE.Color(), cAcc = new THREE.Color(), cAcc2 = new THREE.Color();
  let modelo = null, mixer = null, acoes = {}, atual = null, nomeSecao = 'aceno', fila = 0, clone = null, mixerClone = null;
  const planoSolido = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  const planoFio = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1e4);
  const ouvintesAnim = new Set();

  // ---------- Medidas ----------
  const palcos = [...document.querySelectorAll('[data-cena]')].map((s) => ({ s, nome: s.dataset.cena, palco: s.querySelector('[data-palco]') }));
  let blocos = null;
  function redimensionar() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setSize(W, H, false); composer?.setSize(W, H);
    bloom?.resolution.set(W / 2, H / 2);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    wpp = (2 * CAMZ * TAN) / H;
    fundoU.uRes.value.set(W, H); glitchU.uRes.value.set(W, H);
    chuvaU.uAsp.value = W / H;
    fxU.uEsc.value = H / 900;
    montarBlocos();
    medirTopos(); yMedido = -1;
    pedir();
  }

  // posiciona as peças de cada linguagem dentro das células do grid de blocos (coordenadas de quando a seção está fixada)
  function montarBlocos() {
    const lista = document.querySelector('[data-blocos]');
    if (!lista) return;
    const cont = lista.closest('.ling-pin') || lista;
    const rc = cont.getBoundingClientRect();
    const cels = [...lista.children].map((c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top - rc.top, w: r.width, h: r.height }; });
    blocos = { cont };
    const nAtivo = chuvaGeo.instanceCount, porLang = nAtivo / 8;
    const cont8 = new Array(8).fill(0);
    for (let i = 0; i < nAtivo; i++) {
      const L = i % 8, k = cont8[L]++;
      const c = cels[L]; if (!c) continue;
      const cw = c.w * 0.9, ch = c.h * 0.78;
      const cols = Math.max(1, Math.round(Math.sqrt((porLang * cw) / (ch * 4))));
      const rows = Math.ceil(porLang / cols);
      const tw = Math.min(cw / cols, (ch / rows) * 4);
      const th = tw / 4;
      const col = k % cols, row = Math.floor(k / cols);
      const px = c.x + c.w * 0.05 + tw * (col + 0.5) + (cw - tw * cols) / 2;
      const py = c.y + c.h * 0.08 + ch - th * (row + 0.5);
      aAlvo.set([(px - W / 2) * wpp, -(py - H / 2) * wpp, 0, tw * wpp * 0.92], i * 4);
      aInfo[i * 4 + 2] = (row / rows) * 0.85 + Math.random() * 0.15;
    }
    chuvaGeo.attributes.aAlvo.needsUpdate = true;
    chuvaGeo.attributes.aInfo.needsUpdate = true;
  }

  let topos = [];
  function medirTopos() { const y = scrollY; topos = palcos.map((p) => p.s.getBoundingClientRect().top + y); }
  function secaoAtiva() {
    // a última seção cujo topo já passou do meio da tela (entre seções, fica com a anterior)
    const meio = scrollY + H * 0.5;
    let melhor = palcos[0];
    for (let i = 0; i < palcos.length; i++) if (topos[i] <= meio) melhor = palcos[i];
    return melhor;
  }
  const rPalco = { left: 0, top: 0, width: 0, height: 0, bottom: 0 };
  let yMedido = -1, palcoMedido = null, contTopo = 0, quadros = 0;

  // ---------- Animações ----------
  function tocar(nome, { uma = false, fade = 0.6 } = {}) {
    const a = acoes[nome]; if (!a) return;
    if (a === atual && !uma) return;
    a.reset(); a.enabled = true; a.setEffectiveTimeScale(1); a.setEffectiveWeight(1);
    a.setLoop(uma ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = uma;
    a.play();
    if (atual && atual !== a) atual.crossFadeTo(a, fade, false);
    atual = a;
    ouvintesAnim.forEach((f) => f(nome));
  }
  function cicloSecao() {
    // anima a pose da seção uma vez, descansa e repete
    tocar(nomeSecao, { uma: true });
  }
  function aoTerminar(e) {
    if (e.action !== atual) return;
    if (movimentoReduzido) return;
    tocar('repouso');
    clearTimeout(fila);
    fila = setTimeout(() => { if (atual === acoes.repouso) cicloSecao(); }, nomeSecao === 'aceno' ? 5200 : 1600);
  }
  function trocarSecao(nome) {
    const cfg = SECOES[nome] || SECOES.hero;
    est.secao = nome;
    if (cfg.anim !== nomeSecao) {
      nomeSecao = cfg.anim; clearTimeout(fila);
      if (est.revelado && !movimentoReduzido) { cicloSecao(); est.glitch = Math.max(est.glitch, 0.55); }
    }
    est.tTroca = 0;
  }

  // ---------- Carregamento ----------
  const pronto = new Promise((resolve, reject) => {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    carregarGLB(loader, celular ? 'zolack-leve' : 'zolack').then((gltf) => { aoProgresso(1);
      modelo = gltf.scene;
      const caixa = new THREE.Box3().setFromObject(modelo);
      const tam = caixa.getSize(new THREE.Vector3()), ctr = caixa.getCenter(new THREE.Vector3());
      const k = 1 / tam.y;
      modelo.scale.setScalar(k);
      modelo.position.set(-ctr.x * k, -ctr.y * k, -ctr.z * k);
      const animados = new Set();
      gltf.animations.forEach((c) => c.tracks.forEach((tr) => animados.add(tr.name.slice(0, tr.name.lastIndexOf('.')))));
      if (celular) fundirPorJunta(modelo, animados, [planoSolido]); else fundirMalhas(modelo, animados);
      modelo.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.clippingPlanes = [planoSolido]; if (m.emissive && m.emissiveIntensity !== undefined && m.emissive.getHex() !== 0) m.emissiveIntensity = 2.4; }); } });
      pivo.add(modelo);
      mixer = new THREE.AnimationMixer(modelo);
      gltf.animations.forEach((c) => { acoes[c.name] = mixer.clipAction(c); });
      mixer.addEventListener('finished', aoTerminar);
      // cópia em arame para o efeito de compilação
      clone = modelo.clone(true);
      if (celular) clone.visible = false;
      const fio = new THREE.MeshBasicMaterial({ color: 0xd58cff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: [planoFio] });
      clone.traverse((o) => { if (o.isMesh) { o.material = fio; o.frustumCulled = false; } });
      pivo.add(clone);
      mixerClone = new THREE.AnimationMixer(clone);
      if (movimentoReduzido) { tocar('repouso'); mixer.update(0.8); }
      renderer.compile(cena, camera);
      resolve();
    }).catch(reject);
  });

  function revelar() {
    if (!modelo || est.revelado || est.revelando >= 0) return;
    heroi.visible = true;
    if (movimentoReduzido) { est.revelado = true; planoSolido.constant = 1e4; clone.visible = false; pedir(); return; }
    est.revelando = 0;
    est.glitch = 1;
    const sec = SECOES[est.secao] || SECOES.hero; nomeSecao = sec.anim;
    tocar(nomeSecao, { uma: true });
    const ac = gltfAcaoClone(nomeSecao); ac?.play();
  }
  function gltfAcaoClone(nome) { const a = acoes[nome]; if (!a || !mixerClone) return null; return mixerClone.clipAction(a.getClip()).setLoop(THREE.LoopOnce, 1); }

  // ---------- Quadro ----------
  const v3 = new THREE.Vector3();
  function quadro(agora) {
    est.raf = 0;
    const dt = est.ultimo ? Math.min(0.1, (agora - est.ultimo) / 1000) : 0.016;
    est.ultimo = agora;
    desenhar(movimentoReduzido ? 0 : dt);
    if (est.rodando && est.aba && !movimentoReduzido) est.raf = requestAnimationFrame(quadro);
  }
  function pedir() { if (!est.raf) est.raf = requestAnimationFrame(quadro); }

  function desenhar(dt) {
    est.tempo += dt;
    const t = est.tempo;
    // seção ativa e alvo do herói
    const ativa = secaoAtiva();
    if (ativa && ativa.nome !== est.secao) trocarSecao(ativa.nome);
    est.tTroca += dt;
    quadros++;
    if (ativa?.palco && (scrollY !== yMedido || ativa.palco !== palcoMedido || quadros % 20 === 0)) {
      const rr = ativa.palco.getBoundingClientRect();
      rPalco.left = rr.left; rPalco.top = rr.top; rPalco.width = rr.width; rPalco.height = rr.height; rPalco.bottom = rr.bottom;
      if (blocos) contTopo = blocos.cont.getBoundingClientRect().top;
      yMedido = scrollY; palcoMedido = ativa.palco;
    }
    if (ativa?.palco) {
      const r = rPalco;
      const vis = r.height ? (Math.min(r.bottom, H) - Math.max(r.top, 0)) / Math.min(r.height, H) : 0;
      if (vis > 0.3 || movimentoReduzido) {
        est.alvo.set((r.left + r.width / 2 - W / 2) * wpp, -(r.top + r.height / 2 - H / 2) * wpp, 0);
        est.escala = Math.max(0.2, Math.min(r.height, r.width * 1.25) * wpp * 0.8);
      } else if (celular) {
        // no celular ele se teletransporta: encolhe na borda e reaparece no próximo palco
        est.alvo.set(W * 0.42 * wpp, (r.top > H ? -0.55 : 0.55) * H * wpp, 0);
        est.escala = 0.001;
      } else {
        // companheiro no canto enquanto o próximo palco não chega
        est.alvo.set(W * 0.4 * wpp, -0.1 * H * wpp, 0);
        est.escala = H * 0.36 * wpp;
      }
    }
    const taxa = movimentoReduzido ? 100 : (est.tTroca < 1.2 ? 4.5 : 10);
    if (!est.escalaS) { heroi.position.copy(est.alvo); est.escalaS = est.escala; }
    heroi.position.x = amortecer(heroi.position.x, est.alvo.x, taxa, dt || 1);
    heroi.position.y = amortecer(heroi.position.y, est.alvo.y, taxa, dt || 1);
    est.escalaS = amortecer(est.escalaS, est.escala, taxa, dt || 1);
    heroi.scale.setScalar(est.escalaS);

    // mouse
    est.mouseS.x = amortecer(est.mouseS.x, est.mouse.x, 4, dt || 1);
    est.mouseS.y = amortecer(est.mouseS.y, est.mouse.y, 4, dt || 1);
    const seguir = celular ? Math.sin(t * 0.5) * 0.25 : est.mouseS.x;
    pivo.rotation.y = seguir * 0.55 + (est.tTroca < 1.2 ? Math.sin(est.tTroca * 2.6) * 0.25 * (1.2 - est.tTroca) : 0);
    pivo.rotation.x = -est.mouseS.y * 0.1;
    pivo.position.y = Math.sin(t * 1.4) * 0.008;

    // efeitos por seção
    const cfg = SECOES[est.secao] || SECOES.hero;
    const k = movimentoReduzido ? 1 : 1 - Math.exp(-dt * 2.5);
    cBase.set(cfg.base); cAcc.set(cfg.acc); cAcc2.set(cfg.acc2);
    fundoU.uBase.value.lerp(cBase, k); fundoU.uAcc.value.lerp(cAcc, k); fundoU.uAcc2.value.lerp(cAcc2, k);
    for (const nome of ['chuva', 'escudo', 'marco', 'deploy', 'raio', 'grade']) est.ef[nome] += ((cfg[nome] || 0) - est.ef[nome]) * k;
    fundoU.uGrade.value = est.ef.grade;
    fundoU.uTempo.value = t; fundoU.uRolagem.value = scrollY; fundoU.uMouse.value.copy(est.mouseS);
    v3.copy(heroi.position); v3.y += est.escalaS * 0.1; v3.project(camera);
    fundoU.uBrilho.value.set(v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5);

    // chuva
    chuvaU.uTempo.value = t; chuvaU.uMix.value = est.mix;
    est.ef.dens += ((est.secao === 'ling' ? 1 : 0.35) - est.ef.dens) * k; chuvaU.uDens.value = est.ef.dens;
    chuvaU.uOp.value = Math.max(est.ef.chuva, est.mix > 0.02 && est.secao === 'ling' ? 1 : 0) * (est.revelado || movimentoReduzido ? 1 : 0.5);
    if (blocos) chuvaU.uOffY.value = -contTopo * wpp;

    // escudo, faíscas, raio
    escudoU.uI.value = est.ef.escudo; escudoU.uTempo.value = t;
    rede.material.opacity = est.ef.escudo * 0.35; rede.rotation.y = t * 0.25; rede.rotation.x = t * 0.11;
    escudo.visible = est.ef.escudo > 0.01; rede.visible = secundarios;
    escudo.scale.setScalar(0.85 + est.ef.escudo * 0.15 + Math.sin(t * 3) * 0.006);
    fxU.uTempo.value = t; fxU.uMarco.value = est.ef.marco; fxU.uDeploy.value = est.ef.deploy;
    faiscas.visible = est.ef.marco + est.ef.deploy > 0.01;
    anel2.rotation.z = t * 0.6; anel1.material.opacity = 0.6 + Math.sin(t * 3) * 0.25;
    feixeU.uTempo.value = t;
    anel1.material.color.lerp(est.secao === 'exec' ? COR_CIANO : est.secao === 'lab' ? COR_VERDE : COR_OURO, k);
    if (est.ef.raio > 0.3 && !movimentoReduzido && secundarios) {
      est.proxRaio -= dt; est.raioVida -= dt;
      if (est.proxRaio <= 0) { novoRelampago(); est.raioVida = 0.11; est.proxRaio = 0.35 + Math.random() * 1.1; est.glitch = Math.max(est.glitch, 0.18); }
      const on = est.raioVida > 0 ? 1 : 0;
      raioMat.opacity = on * est.ef.raio; raioLuz.intensity = (on * 6 + 0.8 + Math.random() * 0.6) * est.ef.raio;
    } else { raioMat.opacity = 0; raioLuz.intensity = est.ef.raio * 0.8; }

    // revelação (compilação de baixo para cima)
    if (est.revelando >= 0) {
      est.revelando += dt / 1.6;
      const p = Math.min(1, est.revelando);
      const e = 1 - Math.pow(1 - p, 3);
      const yLocal = -0.55 + e * 1.15;
      heroi.updateMatrixWorld(true);
      v3.set(0, yLocal, 0); heroi.localToWorld(v3);
      planoSolido.constant = v3.y; planoFio.constant = -v3.y;
      feixeU.uI.value = Math.sin(p * Math.PI) * 0.55;
      est.glitch = Math.max(est.glitch, (1 - p) * 0.35);
      if (p >= 1) { est.revelando = -1; est.revelado = true; planoSolido.constant = 1e4; clone.visible = false; feixeU.uI.value = 0; }
    } else if (!est.revelado) { planoSolido.constant = -1e4; }
    if (!est.revelado && est.revelando < 0) { planoFio.constant = 1e4; }
    feixe.visible = feixeU.uI.value > 0.01;

    mixer?.update(dt);
    if (clone?.visible) mixerClone?.update(dt);
    else if (clone && celular && clone.parent) clone.parent.remove(clone);

    est.glitch = Math.max(0, est.glitch - dt * 1.6);
    glitchU.uG.value = movimentoReduzido ? 0 : est.glitch; glitchU.uTempo.value = t;
    renderer.info.reset();
    if (posAtivo) composer.render(dt); else renderer.render(cena, camera);
    if (!movimentoReduzido && est.rodando) gov.quadro(performance.now()); // quadros esporádicos não medem desempenho
    if (quadros % 30 === 0 && window.__ckDesempenho) { window.__ckDesempenho.chamadas = renderer.info.render.calls; window.__ckDesempenho.triangulos = renderer.info.render.triangles; }
  }

  // ---------- Eventos ----------
  addEventListener('pointermove', (e) => { est.mouse.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)); }, { passive: true });
  addEventListener('resize', redimensionar);
  // a altura da página muda (fontes, imagens, pin): remede seções e blocos fora do laço de desenho
  let remedida = 0;
  new ResizeObserver(() => { if (!remedida) remedida = requestAnimationFrame(() => { remedida = 0; montarBlocos(); medirTopos(); yMedido = -1; pedir(); }); }).observe(document.body);
  if (movimentoReduzido) addEventListener('scroll', pedir, { passive: true });
  quandoVisivel(canvas, (v) => { est.aba = v; est.ultimo = 0; if (v && est.rodando) pedir(); else gov.pausar(); });
  addEventListener('pagehide', (e) => { if (!e.persisted) { renderer.dispose(); } });
  redimensionar();

  return {
    pronto,
    iniciar() { est.rodando = true; pedir(); },
    revelar,
    remedir() { montarBlocos(); medirTopos(); yMedido = -1; pedir(); },
    set mix(v) { est.mix = v; if (movimentoReduzido) pedir(); },
    glitch(v) { est.glitch = Math.max(est.glitch, v); },
    reagir(nome) {
      if (!est.revelado || movimentoReduzido || !acoes[nome]) return;
      clearTimeout(fila);
      tocar(nome, { uma: true, fade: 0.3 });
      if (nome === 'bug') est.glitch = Math.max(est.glitch, 0.6);
    },
    aoAnimar(f) { ouvintesAnim.add(f); },
  };
}
