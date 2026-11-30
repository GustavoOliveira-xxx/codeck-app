import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ACESFilmicToneMapping, AmbientLight, CanvasTexture, Clock, DirectionalLight, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildRig, type Rig } from './rig';
import { applyPose, CLIPS, evaluate, type ClipId } from './clips';
import { ZolackFx } from './fx';
import { Vector3 } from 'three';

export type Zolack3DHandle = {
  play: (clip: ClipId) => void;
  pause: () => void;
  resume: () => void;
  seek: (t: number) => void;
  resetView: () => void;
};

type Props = {
  clip: ClipId;
  amp: number;
  speed: number;
  /** Enquadramento inicial: corpo inteiro ou do tronco para cima. */
  framing?: 'full' | 'bust';
  interactive?: boolean;
  /** Toca a animação assim que o modelo carrega (aparição em contexto). */
  autoplay?: boolean;
  label: string;
  onTime?: (t: number, playing: boolean) => void;
  /** Sem painel 3D: o raio sai da lente e o app desenha o resto até o alvo na tela. Recebe a lente em pixels do canvas. */
  externalTarget?: boolean;
  onBeam?: (info: { x: number; y: number; beam: number; impact: number; fix: number; charge: number }) => void;
  /** Chamado quando a cena termina (não chamado em cenas em laço). */
  onEnd?: () => void;
  onReady?: () => void;
  onError?: (message: string) => void;
};

let gltfPromise: Promise<any> | null = null;
function loadModel() {
  if (!gltfPromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // Hospedagens que não servem .glb recebem o mesmo arquivo em base64 (VITE_ZOLACK_MODEL=zolack3d/zolack.glb.b64.txt).
    const file = import.meta.env.VITE_ZOLACK_MODEL || 'zolack3d/zolack.glb';
    const url = `${import.meta.env.BASE_URL}${file}`;
    const load = file.endsWith('.b64.txt')
      ? fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); })
        .then((b64) => Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0)).buffer)
        .then((buf) => loader.parseAsync(buf, ''))
      : loader.loadAsync(url);
    gltfPromise = load.catch((e) => { gltfPromise = null; throw e; });
  }
  return gltfPromise;
}

function contactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const m = new Mesh(new PlaneGeometry(3.4, 1.9), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.005;
  return m;
}

/** Palco 3D do Zolack: carrega o GLB aprovado sob demanda, monta as articulações e toca as poses-chave. */
export const Zolack3D = forwardRef<Zolack3DHandle, Props>(function Zolack3D({ clip, amp, speed, framing = 'full', interactive = true, autoplay = false, label, onTime, onReady, onError, externalTarget = false, onBeam, onEnd }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ t: 0, playing: false, clip, amp, speed, dirty: true });
  const api = useRef<{ resetView: () => void } | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  state.current.amp = amp;
  state.current.speed = speed;
  state.current.dirty = true;

  useImperativeHandle(ref, () => ({
    play: (c) => { Object.assign(state.current, { clip: c, t: 0, playing: true, dirty: true }); },
    pause: () => { state.current.playing = false; state.current.dirty = true; },
    resume: () => { const s = state.current; if (s.t >= CLIPS[s.clip].duration - 0.01) s.t = 0; s.playing = true; },
    seek: (t) => { Object.assign(state.current, { t, playing: false, dirty: true }); },
    resetView: () => api.current?.resetView(),
  }), []);

  useEffect(() => {
    const el = host.current!;
    let disposed = false;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setStatus('error'); onError?.('WebGL indisponível');
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    el.prepend(renderer.domElement);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new AmbientLight(0x6b4fa0, 0.35));
    const key = new DirectionalLight(0xfff1dc, 1.6); key.position.set(3, 7, 6); scene.add(key);
    const rim = new DirectionalLight(0xf2b53a, 2.2); rim.position.set(-5, 4, -4); scene.add(rim);
    const fill = new DirectionalLight(0x9b6bff, 1.1); fill.position.set(5, 2, -3); scene.add(fill);
    const shadow = contactShadow(); scene.add(shadow);

    const camera = new PerspectiveCamera(30, 1, 0.1, 100);
    const views = { full: { pos: [4.6, 3.9, 13.6], target: [0.3, 2.95, 0] }, bust: { pos: [0.6, 3.6, 6.2], target: [0, 3.2, 0] }, wide: { pos: [7.2, 4.5, 18.4], target: [1.75, 3.1, 0.5] } } as const;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 4;
    controls.maxDistance = 16;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.75;
    controls.enabled = interactive;
    const resetView = () => {
      const v = views[!externalTarget && CLIPS[state.current.clip].view === 'wide' && framing === 'full' ? 'wide' : framing];
      camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
      controls.target.set(v.target[0], v.target[1], v.target[2]);
      controls.update();
      state.current.dirty = true;
    };
    resetView();
    api.current = { resetView };
    controls.addEventListener('change', () => { state.current.dirty = true; });

    const resize = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      state.current.dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let rig: Rig | null = null;
    let model: any = null;
    let fx: ZolackFx | null = null;
    let fxClip: ClipId | null = null;
    let lastT = 0;
    const proj = new Vector3();
    loadModel().then((gltf) => {
      if (disposed) return;
      const loaded = gltf.scene.clone(true);
      // Materiais próprios por instância: o brilho da lente é animado sem afetar outras cenas.
      loaded.traverse((o: any) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m: any) => m.clone()) : o.material.clone(); });
      scene.add(loaded);
      rig = buildRig(loaded);
      model = rig.root;
      if (autoplay) Object.assign(state.current, { t: 0, playing: true });
      setStatus('ready');
      onReady?.();
      state.current.dirty = true;
    }).catch((e) => { if (!disposed) { setStatus('error'); onError?.(String(e?.message || e)); } });

    const clock = new Clock();
    let raf = 0;
    let lastReport = -1;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, clock.getDelta());
      const s = state.current;
      const def = CLIPS[s.clip];
      let ended = false;
      if (s.playing) {
        s.t += dt * s.speed;
        if (s.t >= def.duration) {
          if (def.loop) s.t %= def.duration; else { s.t = def.duration; s.playing = false; ended = true; }
        }
        s.dirty = true;
      }
      if (rig && fxClip !== s.clip) {
        fx?.dispose();
        fx = new ZolackFx(scene, rig, CLIPS[s.clip].props ?? [], model, { externalTarget, stamp: CLIPS[s.clip].stamp });
        fxClip = s.clip;
        resetView();
      }
      // Partículas continuam assentando por um instante depois do fim da cena.
      const particlesBusy = !!fx && (s.playing || ended || fx.busy());
      const damping = controls.update();
      if (!s.dirty && !damping && !particlesBusy) return;
      s.dirty = false;
      if (rig) {
        const pose = evaluate(s.clip, s.t, s.amp);
        applyPose(rig, pose);
        if (fx) {
          if (s.t < lastT - 1e-4) fx.reset();
          rig.root.updateMatrixWorld(true);
          fx.update(pose.fx, s.t, dt);
          if (onBeam) {
            proj.copy(fx.lensWorld).project(camera);
            const w = el.clientWidth, h = el.clientHeight;
            onBeam({ x: (proj.x * 0.5 + 0.5) * w, y: (-proj.y * 0.5 + 0.5) * h, beam: pose.fx.beam ?? 0, impact: pose.fx.impact ?? 0, fix: pose.fx.fix ?? 0, charge: pose.fx.charge ?? 0 });
          }
        }
        lastT = s.t;
        const lift = rig.joints.root.position.y;
        shadow.scale.setScalar(1 - Math.min(0.45, lift * 0.45));
        (shadow.material as MeshBasicMaterial).opacity = 1 - Math.min(0.6, lift * 0.6);
      }
      renderer.render(scene, camera);
      if (ended) onEnd?.();
      const rounded = Math.round(s.t * 30);
      if (onTime && (rounded !== lastReport || !s.playing)) { lastReport = rounded; onTime(s.t, s.playing); }
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      fx?.dispose();
      ro.disconnect();
      controls.dispose();
      pmrem.dispose();
      renderer.dispose();
      // Libera o contexto WebGL na hora: o navegador limita quantos podem existir ao mesmo tempo.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [framing, interactive]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { Object.assign(state.current, { clip, t: 0, playing: false, dirty: true }); }, [clip]);

  return (
    <div ref={host} className="z3d" role="img" aria-label={label} data-status={status}>
      {status === 'loading' && <p className="z3d-status">Carregando o modelo 3D…</p>}
      {status === 'error' && <p className="z3d-status">Não foi possível abrir o 3D neste aparelho. A cena usa o GIF.</p>}
    </div>
  );
});

export default Zolack3D;
