import { Group, Mesh, Object3D, Vector3, type Material, type MeshStandardMaterial } from 'three';

/**
 * Articulações do Zolack aprovado (assets/brand/Zolack.glb).
 *
 * O modelo chega como 16 peças rígidas em espaço de mundo, sem esqueleto. Cada articulação é um pivô (Group)
 * posicionado no ponto de giro medido nas caixas das peças; as peças são presas ao pivô com `attach`, que preserva a
 * pose aprovada. Assim a pose de repouso continua idêntica ao arquivo e cada pivô gira a peça e tudo o que vem depois
 * dela na cadeia. Eixos: +Z é a frente do personagem, X negativo é o lado D (direito dele), X positivo é o lado E.
 */
export type JointName =
  | 'root' | 'hips' | 'waist' | 'neck' | 'lens'
  | 'shoulderD' | 'wristD' | 'fingersD' | 'shoulderE' | 'wristE' | 'fingersE'
  | 'hipD' | 'kneeD' | 'ankleD' | 'hipE' | 'kneeE' | 'ankleE';

type JointDef = { name: JointName; parent: JointName | null; at: [number, number, number]; parts: string[] };

export const JOINTS: JointDef[] = [
  { name: 'root', parent: null, at: [0, 0, 0], parts: [] },
  { name: 'hips', parent: 'root', at: [0, 2.15, 0], parts: ['03'] },
  { name: 'waist', parent: 'hips', at: [0, 2.3, 0], parts: ['01', '04'] },
  { name: 'neck', parent: 'waist', at: [0, 3.98, 0.02], parts: ['02'] },
  { name: 'lens', parent: 'neck', at: [0.05, 4.175, 0.27], parts: [] },
  { name: 'shoulderD', parent: 'waist', at: [-0.74, 3.4, 0], parts: ['05D'] },
  { name: 'wristD', parent: 'shoulderD', at: [-1.22, 1.97, 0.05], parts: ['06D'] },
  { name: 'fingersD', parent: 'wristD', at: [-1.18, 1.68, 0.07], parts: ['07D'] },
  { name: 'shoulderE', parent: 'waist', at: [0.77, 3.4, 0], parts: ['05E'] },
  { name: 'wristE', parent: 'shoulderE', at: [1.25, 1.97, 0.05], parts: ['06E'] },
  { name: 'fingersE', parent: 'wristE', at: [1.21, 1.68, 0.07], parts: ['07E'] },
  { name: 'hipD', parent: 'hips', at: [-0.46, 2.15, 0], parts: ['08D'] },
  { name: 'kneeD', parent: 'hipD', at: [-0.59, 1.15, 0.03], parts: ['09D'] },
  { name: 'ankleD', parent: 'kneeD', at: [-0.66, 0.45, 0.04], parts: ['10D'] },
  { name: 'hipE', parent: 'hips', at: [0.48, 2.15, 0], parts: ['08E'] },
  { name: 'kneeE', parent: 'hipE', at: [0.61, 1.15, 0.03], parts: ['09E'] },
  { name: 'ankleE', parent: 'kneeE', at: [0.69, 0.45, 0.04], parts: ['10E'] },
];

/** Comprimentos verticais da perna (quadril→joelho, joelho→tornozelo) para o cálculo de flexão com os pés no chão. */
export const LEG = { thigh: 1.0, shin: 0.7 };

export type Rig = {
  root: Group;
  joints: Record<JointName, Group>;
  rest: Record<JointName, Vector3>;
  lensMaterials: MeshStandardMaterial[];
  lensGlowBase: number[];
};

function partCode(name: string) {
  return name.replace(/^\s+/, '').split(/[\s_|]/)[0];
}

/** Monta os pivôs sobre a cena carregada do GLB. Retorna a raiz articulada (substitui a raiz original na cena). */
export function buildRig(scene: Object3D): Rig {
  scene.updateMatrixWorld(true);
  const parts = new Map<string, Object3D>();
  scene.traverse((o) => {
    const code = partCode(o.name || '');
    if (/^\d\d[DE]?$/.test(code) && !parts.has(code)) parts.set(code, o);
  });

  // Lente e reflexo: primitivas próprias dentro da óptica (material "Lente • rubi" e "Reflexo óptico").
  const lensMeshes: Mesh[] = [];
  parts.get('02')?.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) {
      const names = (Array.isArray(m.material) ? m.material : [m.material]).map((x: Material) => x.name || '');
      if (names.some((n) => /Lente|Reflexo/.test(n))) lensMeshes.push(m);
    }
  });

  const joints = {} as Record<JointName, Group>;
  const rest = {} as Record<JointName, Vector3>;
  const root = new Group();
  root.name = 'Zolack | articulado';
  for (const j of JOINTS) {
    const g = new Group();
    g.name = `junta.${j.name}`;
    const world = new Vector3(...j.at);
    if (j.parent) {
      const parent = joints[j.parent];
      parent.add(g);
      g.position.copy(parent.worldToLocal(world.clone()));
    } else {
      root.add(g);
      g.position.copy(world);
    }
    g.updateMatrixWorld(true);
    joints[j.name] = g;
    rest[j.name] = g.position.clone();
  }
  // A raiz precisa estar no mundo para `attach` calcular as transformações corretas.
  scene.parent?.add(root);
  root.updateMatrixWorld(true);
  for (const j of JOINTS) for (const code of j.parts) {
    const part = parts.get(code);
    if (part) joints[j.name].attach(part);
  }
  for (const m of lensMeshes) joints.lens.attach(m);
  scene.parent?.remove(scene);

  const lensMaterials: MeshStandardMaterial[] = [];
  for (const m of lensMeshes) {
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as MeshStandardMaterial[];
    for (const mat of mats) if (mat && 'emissiveIntensity' in mat) lensMaterials.push(mat);
  }
  return { root, joints, rest, lensMaterials, lensGlowBase: lensMaterials.map((m) => m.emissiveIntensity ?? 1) };
}

/**
 * Flexão de perna com o pé plantado: dado quanto o quadril desce, devolve os ângulos (graus) de quadril, joelho e
 * tornozelo no plano sagital. Joelho para a frente, canela para trás e pé paralelo ao chão.
 */
export function legBend(drop: number) {
  const { thigh: a, shin: b } = LEG;
  const D = Math.max(0.6, Math.min(a + b, a + b - drop));
  // Resolve a·cos(α) + b·cos(β) = D com a·sin(α) = b·sin(β) por bisseção em α.
  let lo = 0, hi = Math.PI / 2;
  for (let i = 0; i < 40; i++) {
    const al = (lo + hi) / 2;
    const be = Math.asin(Math.min(1, (a * Math.sin(al)) / b));
    const h = a * Math.cos(al) + b * Math.cos(be);
    if (h > D) lo = al; else hi = al;
  }
  const al = (lo + hi) / 2;
  const be = Math.asin(Math.min(1, (a * Math.sin(al)) / b));
  const deg = 180 / Math.PI;
  return { hip: -al * deg, knee: (al + be) * deg, ankle: -be * deg };
}
