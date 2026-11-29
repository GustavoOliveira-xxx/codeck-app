// Ferramenta de desenvolvimento: gera assets/brand/Zolack-articulado.glb (modelo aprovado + articulações + animações).
// Usada por e2e/export-zolack-rig.mjs no servidor de desenvolvimento do Vite; não entra no bundle do lab.
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Scene } from 'three';
import { buildRig, type JointName } from './rig';
import { applyPose, CLIPS, evaluate, type ClipId } from './clips';

export async function exportRig(url: string): Promise<string> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = new Scene();
  scene.add(gltf.scene);
  const rig = buildRig(gltf.scene);
  const names = Object.keys(rig.joints) as JointName[];
  const clips: AnimationClip[] = [];
  for (const id of ['pista', 'marco', 'repouso'] as ClipId[]) {
    const def = CLIPS[id];
    const fps = 30;
    const n = Math.round(def.duration * fps) + 1;
    const times = Array.from({ length: n }, (_, i) => Math.min(def.duration, i / fps));
    const q: Record<string, number[]> = {}, pos: Record<string, number[]> = {}, scl: Record<string, number[]> = {};
    for (const t of times) {
      applyPose(rig, evaluate(id, t, 1));
      for (const j of names) {
        const g = rig.joints[j];
        (q[j] ??= []).push(g.quaternion.x, g.quaternion.y, g.quaternion.z, g.quaternion.w);
        (pos[j] ??= []).push(g.position.x, g.position.y, g.position.z);
        (scl[j] ??= []).push(g.scale.x, g.scale.y, g.scale.z);
      }
    }
    const tracks = names.flatMap((j) => {
      const name = rig.joints[j].name;
      const out: (QuaternionKeyframeTrack | VectorKeyframeTrack)[] = [new QuaternionKeyframeTrack(`${name}.quaternion`, times, q[j])];
      if (j === 'root' || j === 'hips') out.push(new VectorKeyframeTrack(`${name}.position`, times, pos[j]));
      if (j === 'waist' || j === 'lens') out.push(new VectorKeyframeTrack(`${name}.scale`, times, scl[j]));
      return out;
    });
    clips.push(new AnimationClip(id, def.duration, tracks));
  }
  applyPose(rig, evaluate('repouso', 0, 1));
  const glb = (await new GLTFExporter().parseAsync(rig.root, { binary: true, animations: clips })) as ArrayBuffer;
  let bin = '';
  const bytes = new Uint8Array(glb);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
