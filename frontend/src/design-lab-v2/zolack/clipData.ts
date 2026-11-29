import type { JointName } from './rig';

/**
 * Animações 3D do Zolack descritas como poses-chave. Cada chave herda os valores da anterior e só declara o que muda;
 * a curva de chegada (`ease`) define antecipação, impulso e acomodação. O mesmo avaliador serve para tocar,
 * pausar, arrastar a linha do tempo e exportar um GLB com as animações.
 */
export type Rot = [number, number, number];
export type Pose = Partial<Record<JointName, Rot>> & { crouch?: number; lift?: number; focus?: number; glow?: number; squash?: number };
export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'back' | 'backBig' | 'snap';
export type Key = { t: number; ease?: Ease; pose: Pose };
export type ClipId = 'pista' | 'marco' | 'repouso';

export type ClipDef = { id: ClipId; label: string; duration: number; loop?: boolean; keys: Key[]; beats: { t: number; label: string }[] };


// Lado D = braço/perna direitos do personagem (X negativo). Abrir o braço D é girar Z negativo; o E, Z positivo.
export const CLIPS: Record<ClipId, ClipDef> = {
  pista: {
    id: 'pista', label: 'Pista: inclina, foca a lente e aponta', duration: 3.4,
    beats: [{ t: 0.35, label: 'antecipação' }, { t: 0.9, label: 'inclina' }, { t: 1.25, label: 'foca a lente' }, { t: 1.6, label: 'aponta' }, { t: 2.9, label: 'volta ao repouso' }],
    keys: [
      { t: 0, pose: {} },
      // Antecipação: recua o tronco, ergue a cabeça e encolhe um pouco antes de ir para a frente.
      { t: 0.35, ease: 'inOut', pose: { waist: [-7, 4, 0], neck: [-10, 6, 0], crouch: 0.05, shoulderE: [8, 0, 6], shoulderD: [6, 0, -4] } },
      // Inclina na direção da pista (lado E, à direita de quem olha) e olha para ela.
      { t: 0.9, ease: 'back', pose: { waist: [16, -10, -5], neck: [14, -22, -6], crouch: 0.12, shoulderD: [-8, 0, -10], wristD: [0, 0, 8] } },
      // Foca a lente: o tubo avança e o brilho sobe.
      { t: 1.25, ease: 'backBig', pose: { focus: 1.75, glow: 2.6, neck: [18, -26, -8] } },
      // Aponta: o braço E sobe para a frente e para o lado; a mão abre.
      { t: 1.6, ease: 'back', pose: { shoulderE: [-62, 18, 52], wristE: [0, 0, -18], fingersE: [-30, 0, 0], waist: [14, -16, -4] } },
      { t: 2.0, ease: 'inOut', pose: { neck: [10, -24, -4], shoulderE: [-58, 18, 50] } },
      { t: 2.35, ease: 'inOut', pose: { neck: [16, -26, -6], focus: 1.6, glow: 2.2 } },
      { t: 2.9, ease: 'inOut', pose: { waist: [2, 0, 0], neck: [0, 0, 0], crouch: 0.03, focus: 1, glow: 1, shoulderE: [0, 0, 4], wristE: [0, 0, 0], fingersE: [0, 0, 0], shoulderD: [0, 0, 0], wristD: [0, 0, 0] } },
      { t: 3.4, ease: 'out', pose: { waist: [0, 0, 0], crouch: 0, shoulderE: [0, 0, 0] } },
    ],
  },
  marco: {
    id: 'marco', label: 'Marco: flexiona, ganha impulso e abre os braços', duration: 3.0,
    beats: [{ t: 0.5, label: 'flexiona' }, { t: 0.82, label: 'impulso' }, { t: 1.08, label: 'abre os braços' }, { t: 1.42, label: 'aterrissa' }, { t: 2.5, label: 'acomoda' }],
    keys: [
      { t: 0, pose: {} },
      // Antecipação longa: agacha, inclina, leva os braços para trás e baixa a cabeça.
      { t: 0.5, ease: 'inOut', pose: { crouch: 0.42, waist: [16, 0, 0], neck: [12, 0, 0], shoulderD: [34, 0, -8], shoulderE: [34, 0, 8], squash: 0.04 } },
      { t: 0.62, ease: 'linear', pose: { crouch: 0.46, squash: 0.05 } },
      // Impulso: estica tudo e sobe, braços abrindo para cima.
      { t: 0.82, ease: 'snap', pose: { crouch: 0, lift: 0.62, waist: [-10, 0, 0], neck: [-14, 0, 0], shoulderD: [-10, 0, -118], shoulderE: [-10, 0, 118], wristD: [0, 0, -14], wristE: [0, 0, 14], fingersD: [-26, 0, 0], fingersE: [-26, 0, 0], squash: -0.05, glow: 2.4 } },
      { t: 1.08, ease: 'out', pose: { lift: 0.92, shoulderD: [-6, 0, -132], shoulderE: [-6, 0, 132], squash: -0.02, focus: 1.35 } },
      // Aterrissa absorvendo o impacto.
      { t: 1.42, ease: 'in', pose: { lift: 0, crouch: 0.3, waist: [10, 0, 0], neck: [6, 0, 0], shoulderD: [0, 0, -96], shoulderE: [0, 0, 96], squash: 0.05 } },
      // Volta com impulso e segura a pose de comemoração.
      { t: 1.7, ease: 'back', pose: { crouch: 0.02, waist: [-4, 0, 0], neck: [-8, 0, 0], shoulderD: [-4, 0, -108], shoulderE: [-4, 0, 108], squash: 0, glow: 2 } },
      { t: 2.05, ease: 'inOut', pose: { neck: [-4, 8, 4], crouch: 0.06 } },
      { t: 2.5, ease: 'inOut', pose: { crouch: 0, neck: [0, 0, 0], waist: [0, 0, 0], shoulderD: [0, 0, -20], shoulderE: [0, 0, 20], wristD: [0, 0, 0], wristE: [0, 0, 0], fingersD: [0, 0, 0], fingersE: [0, 0, 0], focus: 1, glow: 1 } },
      { t: 3.0, ease: 'out', pose: { shoulderD: [0, 0, 0], shoulderE: [0, 0, 0] } },
    ],
  },
  repouso: {
    id: 'repouso', label: 'Repouso: respiração', duration: 3.2, loop: true,
    beats: [],
    keys: [
      { t: 0, pose: {} },
      { t: 1.6, ease: 'inOut', pose: { waist: [-1.5, 0, 0], neck: [-2, 3, 0], shoulderD: [0, 0, -2.5], shoulderE: [0, 0, 2.5], crouch: -0.0, glow: 1.25 } },
      { t: 3.2, ease: 'inOut', pose: { waist: [0, 0, 0], neck: [0, 0, 0], shoulderD: [0, 0, 0], shoulderE: [0, 0, 0], glow: 1 } },
    ],
  },
};

