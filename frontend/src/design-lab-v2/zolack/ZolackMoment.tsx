import { lazy, Suspense, useState } from 'react';
import { ZGif } from '../ui';
import type { ClipId } from './clipData';

const Zolack3D = lazy(() => import('./Zolack3D'));

export type ZolackMode = '3d' | 'gif';
export const NO_WEBGL = 'Este navegador não oferece WebGL.';

let probe: boolean | null = null;
/** Testa o WebGL uma vez por página e devolve o contexto de teste na hora (o navegador limita quantos existem). */
function hasWebGL() {
  if (probe !== null) return probe;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    probe = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { probe = false; }
  return probe;
}

/** Decide se o aparelho deve abrir o 3D: sem WebGL, economia de dados, pouca memória ou movimento reduzido usam o GIF. */
export function capability(): { ok: boolean; reason: string | null } {
  if (typeof window === 'undefined') return { ok: false, reason: 'sem janela' };
  if (!hasWebGL()) return { ok: false, reason: NO_WEBGL };
  const nav = navigator as any;
  if (nav.connection?.saveData) return { ok: false, reason: 'A economia de dados está ligada.' };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return { ok: false, reason: 'O aparelho tem pouca memória disponível.' };
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return { ok: false, reason: 'O sistema pede movimento reduzido.' };
  return { ok: true, reason: null };
}

const GIF_FOR: Record<ClipId, 'think' | 'celebrate' | 'idle' | 'wave' | 'heart'> = {
  pista: 'think', varredura: 'think', bug: 'think', marco: 'celebrate', compilar: 'celebrate', raio: 'heart', escudo: 'idle', deploy: 'wave', aceno: 'wave', repouso: 'idle',
};

/** Aparição do Zolack num grande momento: 3D quando a cena pede e o aparelho aguenta; GIF nos outros casos. */
export function ZolackMoment({ clip, mode, size = 180, amp = 1, reduced = false }: { clip: ClipId; mode: ZolackMode; size?: number; amp?: number; reduced?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [cap] = useState(capability);
  if (mode === 'gif' || reduced || failed || !cap.ok) {
    return <ZGif move={GIF_FOR[clip]} size={size} still={reduced} />;
  }
  return (
    <div className="zm" style={{ width: size, height: size * 1.25 }}>
      <Suspense fallback={<ZGif move={GIF_FOR[clip]} size={size} still />}>
        <Zolack3D clip={clip} amp={amp} speed={1} autoplay interactive={false}
          label={clip === 'marco' ? 'Zolack 3D flexiona os joelhos, salta e abre os braços' : 'Zolack 3D se inclina, foca a lente e aponta'}
          onError={() => setFailed(true)} />
      </Suspense>
    </div>
  );
}
