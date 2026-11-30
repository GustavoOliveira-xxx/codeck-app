import { Euler, MathUtils, Quaternion } from 'three';
import { legBend, type JointName, type Rig } from './rig';
import { CLIPS, type ClipDef, type ClipId, type Ease, type FxChannel, type Rot } from './clipData';

export { CLIPS, CLIP_ORDER, type ClipId, type FxChannel } from './clipData';

const ease: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: (x) => x * x * x,
  out: (x) => 1 - Math.pow(1 - x, 3),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  backBig: (x) => { const c = 3.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  snap: (x) => 1 - Math.pow(1 - x, 5),
};

export type Full = { rot: Partial<Record<JointName, Rot>>; crouch: number; lift: number; lens: number; glow: number; squash: number; fx: Partial<Record<FxChannel, number>> };

function resolveKeys(def: ClipDef): { t: number; ease: Ease; full: Full }[] {
  const out: { t: number; ease: Ease; full: Full }[] = [];
  let prev: Full = { rot: {}, crouch: 0, lift: 0, lens: 1, glow: 1, squash: 0, fx: {} };
  for (const k of def.keys) {
    const { crouch, lift, focus, glow, squash, fx, ...rot } = k.pose;
    const full: Full = {
      rot: { ...prev.rot, ...(rot as Partial<Record<JointName, Rot>>) },
      crouch: crouch ?? prev.crouch, lift: lift ?? prev.lift, lens: focus ?? prev.lens, glow: glow ?? prev.glow, squash: squash ?? prev.squash,
      fx: { ...prev.fx, ...(fx || {}) },
    };
    out.push({ t: k.t, ease: k.ease ?? 'inOut', full });
    prev = full;
  }
  return out;
}

const cache = new Map<ClipId, ReturnType<typeof resolveKeys>>();

/** Avalia a pose no instante t. `amp` amplia os desvios em relação ao repouso (1 = expressivo, 1.3 = exagerado). */
export function evaluate(id: ClipId, t: number, amp = 1): Full {
  const def = CLIPS[id];
  let keys = cache.get(id);
  if (!keys) { keys = resolveKeys(def); cache.set(id, keys); }
  const time = def.loop ? ((t % def.duration) + def.duration) % def.duration : MathUtils.clamp(t, 0, def.duration);
  let i = 1;
  while (i < keys.length - 1 && keys[i].t < time) i++;
  const a = keys[i - 1], b = keys[i];
  const span = Math.max(1e-6, b.t - a.t);
  const x = MathUtils.clamp((time - a.t) / span, 0, 1);
  const e = ease[b.ease](x);
  const mix = (p: number, q: number) => p + (q - p) * e;
  const rot: Partial<Record<JointName, Rot>> = {};
  const names = new Set([...Object.keys(a.full.rot), ...Object.keys(b.full.rot)]) as Set<JointName>;
  for (const n of names) {
    const p = a.full.rot[n] ?? [0, 0, 0], q = b.full.rot[n] ?? [0, 0, 0];
    rot[n] = [mix(p[0], q[0]) * amp, mix(p[1], q[1]) * amp, mix(p[2], q[2]) * amp];
  }
  return {
    rot,
    crouch: mix(a.full.crouch, b.full.crouch) * amp,
    lift: mix(a.full.lift, b.full.lift) * amp,
    lens: 1 + (mix(a.full.lens, b.full.lens) - 1) * amp,
    glow: 1 + (mix(a.full.glow, b.full.glow) - 1) * amp,
    squash: mix(a.full.squash, b.full.squash) * amp,
    fx: mixFx(a.full.fx, b.full.fx, e),
  };
}

/** Canais de efeito interpolam sem amplificação (o raio não fica "mais comprido" no exagerado). */
function mixFx(a: Partial<Record<FxChannel, number>>, b: Partial<Record<FxChannel, number>>, e: number) {
  const out: Partial<Record<FxChannel, number>> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<FxChannel>) {
    const p = a[k] ?? 0, q = b[k] ?? 0;
    // Canais de gatilho (burst) não interpolam: valem o da chave seguinte assim que ela começa.
    out[k] = k === 'burst' ? (e > 0 ? q : p) : p + (q - p) * Math.min(1, Math.max(0, e));
  }
  return out;
}

const D2R = Math.PI / 180;
const euler = new Euler();
const quat = new Quaternion();

/** Aplica uma pose ao rig. As pernas são calculadas a partir de `crouch` para manter os pés plantados. */
export function applyPose(rig: Rig, pose: Full) {
  const { joints, rest } = rig;
  for (const name of Object.keys(joints) as JointName[]) {
    if (name.startsWith('hip') && name !== 'hips') continue;
    if (name.startsWith('knee') || name.startsWith('ankle')) continue;
    const r = pose.rot[name] ?? [0, 0, 0];
    euler.set(r[0] * D2R, r[1] * D2R, r[2] * D2R, 'XYZ');
    joints[name].quaternion.copy(quat.setFromEuler(euler));
  }
  // Pernas: flexão com pé plantado (crouch > 0). No ar (lift > 0) as pernas recolhem um pouco.
  const drop = Math.max(0, pose.crouch);
  const air = Math.min(1, pose.lift / 0.5);
  const bend = legBend(drop + air * 0.12);
  for (const side of ['D', 'E'] as const) {
    const s = side === 'D' ? -1 : 1;
    const hipExtra = pose.rot[`hip${side}` as JointName] ?? [0, 0, 0];
    euler.set((bend.hip + hipExtra[0]) * D2R, hipExtra[1] * D2R, (hipExtra[2] + s * drop * 6) * D2R, 'XYZ');
    joints[`hip${side}` as JointName].quaternion.setFromEuler(euler);
    euler.set(bend.knee * D2R, 0, 0, 'XYZ');
    joints[`knee${side}` as JointName].quaternion.setFromEuler(euler);
    euler.set((bend.ankle - air * 10) * D2R, 0, -s * drop * 6 * D2R, 'XYZ');
    joints[`ankle${side}` as JointName].quaternion.setFromEuler(euler);
  }
  joints.hips.position.copy(rest.hips);
  joints.hips.position.y -= drop;
  joints.root.position.copy(rest.root);
  joints.root.position.y += Math.max(0, pose.lift);
  // Compressão e estiramento discretos no tronco (o corpo é rígido; só um toque de desenho animado).
  const sq = pose.squash;
  joints.waist.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
  joints.lens.scale.set(1 + (pose.lens - 1) * 0.15, 1 + (pose.lens - 1) * 0.15, pose.lens);
  rig.lensMaterials.forEach((m, i) => { m.emissiveIntensity = rig.lensGlowBase[i] * pose.glow; });
}
