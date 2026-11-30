import type { JointName } from './rig';

/**
 * Animações 3D do Zolack descritas como poses-chave. Cada chave herda os valores da anterior e só declara o que muda;
 * a curva de chegada (`ease`) define antecipação, impulso e acomodação. Os canais `fx` controlam os efeitos de
 * programação (raio da lente, painel de código, teclado holográfico, escudo, bug, teletransporte, chaves voando).
 * Sem dependência do three.js: este arquivo entra no pacote principal do lab só com dados.
 *
 * Eixos: +Z é a frente do personagem. Girar o pescoço em Y positivo vira o rosto para +X (direita de quem olha,
 * lado E do personagem). Abrir o braço D é girar Z negativo; o E, Z positivo.
 */
export type Rot = [number, number, number];
export type FxChannel =
  | 'holo' | 'fix' | 'scan' | 'mark' | 'charge' | 'beam' | 'impact' | 'type' | 'stamp' | 'shield' | 'reveal'
  | 'bug' | 'catch' | 'burst' | 'orbit';
export type Pose = Partial<Record<JointName, Rot>> & { crouch?: number; lift?: number; focus?: number; glow?: number; squash?: number; fx?: Partial<Record<FxChannel, number>> };
export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'back' | 'backBig' | 'snap';
export type Key = { t: number; ease?: Ease; pose: Pose };
export type ClipId = 'pista' | 'marco' | 'repouso' | 'raio' | 'varredura' | 'compilar' | 'escudo' | 'deploy' | 'bug' | 'aceno';
export type Prop = 'panel' | 'beam' | 'charge' | 'keyboard' | 'snippets' | 'stamp' | 'shield' | 'reveal' | 'bug' | 'braces' | 'orbit';

export type ClipDef = {
  id: ClipId; label: string; short: string; duration: number; loop?: boolean; keys: Key[];
  beats: { t: number; label: string }[];
  props?: Prop[];
  /** Texto do carimbo holográfico (quando a cena usa `stamp`). */
  stamp?: string;
  /** Enquadramento: `wide` abre espaço para o painel de código à direita. */
  view?: 'full' | 'wide';
  /** Onde a cena faz sentido no app. */
  when: string;
};

const R = (x: number, y: number, z: number): Rot => [x, y, z];

/** Digitação: alterna os punhos sobre o teclado holográfico em batidas curtas. */
function typing(start: number, beats: number, step = 0.09): Key[] {
  return Array.from({ length: beats }, (_, i) => ({
    t: +(start + (i + 1) * step).toFixed(3), ease: 'inOut' as Ease,
    pose: i % 2
      ? { wristD: R(42, 0, 0), wristE: R(22, 0, 0), shoulderD: R(-50, 0, 10), shoulderE: R(-56, 0, -10), neck: R(16, (i % 4) - 1.5, 0) }
      : { wristD: R(22, 0, 0), wristE: R(42, 0, 0), shoulderD: R(-56, 0, 10), shoulderE: R(-50, 0, -10), neck: R(15, 1.5 - (i % 4), 0) },
  }));
}

/** Aceno: o punho E balança algumas vezes com o braço erguido. */
function waving(start: number, times: number, step = 0.16): Key[] {
  return Array.from({ length: times * 2 }, (_, i) => ({
    t: +(start + (i + 1) * step).toFixed(3), ease: 'inOut' as Ease,
    pose: { wristE: R(0, 0, i % 2 ? 22 : -26), fingersE: R(i % 2 ? -10 : -24, 0, 0), neck: R(-4, 8, i % 2 ? 4 : 7) },
  }));
}

export const CLIPS: Record<ClipId, ClipDef> = {
  raio: {
    id: 'raio', label: 'Raio compilador: carrega a lente e dispara no bug', short: 'Raio compilador', duration: 4.4, view: 'wide',
    props: ['panel', 'charge', 'beam', 'stamp', 'braces'], stamp: 'BUG CORRIGIDO',
    when: 'Acerto num exercício de depuração: o raio sai da lente, acerta a linha com erro e o código se conserta na hora.',
    beats: [{ t: 0.5, label: 'mira' }, { t: 1.05, label: 'carrega' }, { t: 1.55, label: 'dispara' }, { t: 2.1, label: 'conserta' }, { t: 2.8, label: 'comemora' }],
    keys: [
      { t: 0, pose: { fx: { holo: 0 } } },
      { t: 0.45, ease: 'out', pose: { fx: { holo: 1 }, waist: R(0, 14, 0), neck: R(2, 34, 0) } },
      // Antecipação: recua, encolhe e puxa os braços; a lente acumula energia.
      { t: 1.05, ease: 'inOut', pose: { waist: R(-12, 18, 0), neck: R(-12, 40, 0), crouch: 0.16, shoulderD: R(28, 0, -14), shoulderE: R(28, 0, 14), wristD: R(-20, 0, 0), wristE: R(-20, 0, 0), focus: 1.5, glow: 3.2, squash: 0.03, fx: { charge: 1 } } },
      { t: 1.45, ease: 'linear', pose: { neck: R(-10, 40, 2), focus: 1.9, glow: 4.2, fx: { charge: 1 } } },
      // Disparo: o corpo vai para a frente, os braços abrem com o tranco.
      { t: 1.58, ease: 'snap', pose: { waist: R(14, 18, 0), neck: R(8, 40, 0), crouch: 0.05, shoulderD: R(-8, 0, -38), shoulderE: R(-8, 0, 38), squash: -0.04, focus: 2.1, glow: 4.5, fx: { charge: 0.2, beam: 1, impact: 1 } } },
      { t: 1.9, ease: 'linear', pose: { waist: R(10, 18, 0), neck: R(6, 40, 0), squash: 0, fx: { beam: 1, impact: 1, charge: 0 } } },
      { t: 2.15, ease: 'out', pose: { fx: { beam: 1, impact: 1, fix: 1 } } },
      { t: 2.4, ease: 'in', pose: { focus: 1, glow: 1.6, fx: { beam: 0, impact: 0 } } },
      // Comemora: punho E para cima, com quique.
      { t: 2.8, ease: 'back', pose: { waist: R(-4, 6, 0), neck: R(-10, 14, 4), crouch: 0.02, shoulderE: R(-150, 0, 26), wristE: R(0, 0, -10), fingersE: R(30, 0, 0), shoulderD: R(0, 0, -16), lift: 0.12, fx: { stamp: 1, burst: 1 } } },
      { t: 3.1, ease: 'inOut', pose: { shoulderE: R(-130, 0, 22), lift: 0, crouch: 0.06 } },
      { t: 3.35, ease: 'back', pose: { shoulderE: R(-148, 0, 24), crouch: 0 } },
      { t: 3.9, ease: 'inOut', pose: { waist: R(0, 0, 0), neck: R(0, 0, 0), shoulderE: R(0, 0, 4), wristE: R(0, 0, 0), fingersE: R(0, 0, 0), shoulderD: R(0, 0, 0), wristD: R(0, 0, 0), glow: 1, fx: { stamp: 0, holo: 0.85 } } },
      { t: 4.4, ease: 'out', pose: { shoulderE: R(0, 0, 0), fx: { holo: 0 } } },
    ],
  },
  varredura: {
    id: 'varredura', label: 'Varredura: a lente escaneia o código e marca a região', short: 'Varredura', duration: 4.0, view: 'wide',
    props: ['panel', 'beam'],
    when: 'Dica de depuração: ele varre o documento com a lente e marca a região do problema, sem apontar a linha exata.',
    beats: [{ t: 0.5, label: 'liga a lente' }, { t: 1.6, label: 'varre' }, { t: 2.7, label: 'marca a região' }, { t: 3.4, label: 'volta' }],
    keys: [
      { t: 0, pose: { fx: { holo: 0 } } },
      { t: 0.5, ease: 'out', pose: { fx: { holo: 1, scan: 0.02 }, waist: R(2, 12, 0), neck: R(-2, 34, 0), focus: 1.4, glow: 2.4, shoulderD: R(0, 0, -18), wristD: R(0, 0, 20) } },
      { t: 0.7, ease: 'out', pose: { fx: { beam: 0.6 } } },
      { t: 1.6, ease: 'inOut', pose: { fx: { scan: 1 }, neck: R(14, 36, 0) } },
      { t: 2.3, ease: 'inOut', pose: { fx: { scan: 0.15 }, neck: R(0, 34, 0) } },
      { t: 2.75, ease: 'inOut', pose: { fx: { scan: 0.72, mark: 1 }, neck: R(10, 36, -4), shoulderE: R(-60, 22, 46), fingersE: R(-28, 0, 0) } },
      { t: 3.2, ease: 'inOut', pose: { fx: { beam: 0 }, focus: 1, glow: 1.4 } },
      { t: 4.0, ease: 'inOut', pose: { waist: R(0, 0, 0), neck: R(0, 0, 0), shoulderE: R(0, 0, 0), fingersE: R(0, 0, 0), shoulderD: R(0, 0, 0), wristD: R(0, 0, 0), glow: 1, fx: { holo: 0.6, scan: 0.72, mark: 1 } } },
    ],
  },
  compilar: {
    id: 'compilar', label: 'Compilar: digita no teclado holográfico e o build passa', short: 'Compilar', duration: 4.2,
    props: ['keyboard', 'snippets', 'stamp', 'braces'], stamp: 'COMPILADO',
    when: 'Aula concluída: ele digita, os trechos de código sobem e o carimbo "compilado" fecha a aula.',
    beats: [{ t: 0.4, label: 'mãos no teclado' }, { t: 1.3, label: 'digita' }, { t: 2.45, label: 'compila' }, { t: 2.7, label: 'vibra' }, { t: 3.7, label: 'acomoda' }],
    keys: [
      { t: 0, pose: { fx: { holo: 0 } } },
      { t: 0.4, ease: 'out', pose: { fx: { holo: 1, type: 1 }, shoulderD: R(-54, 0, 10), shoulderE: R(-54, 0, -10), wristD: R(30, 0, 0), wristE: R(30, 0, 0), neck: R(16, 0, 0), waist: R(6, 0, 0), crouch: 0.05 } },
      ...typing(0.4, 18),
      { t: 2.2, ease: 'inOut', pose: { fx: { type: 0 }, neck: R(-14, 0, 0), waist: R(-6, 0, 0), shoulderD: R(-30, 0, 0), shoulderE: R(-30, 0, 0), wristD: R(0, 0, 0), wristE: R(0, 0, 0), crouch: 0.2, glow: 2 } },
      { t: 2.45, ease: 'snap', pose: { fx: { stamp: 1, burst: 1, orbit: 1 }, lift: 0.3, crouch: 0, shoulderD: R(-8, 0, -150), shoulderE: R(-8, 0, 150), fingersD: R(-24, 0, 0), fingersE: R(-24, 0, 0), neck: R(-18, 0, 0), squash: -0.04 } },
      { t: 2.75, ease: 'in', pose: { lift: 0, crouch: 0.16, squash: 0.04 } },
      { t: 3.0, ease: 'back', pose: { crouch: 0, squash: 0, shoulderD: R(-4, 0, -130), shoulderE: R(-4, 0, 130) } },
      { t: 3.7, ease: 'inOut', pose: { shoulderD: R(0, 0, -10), shoulderE: R(0, 0, 10), fingersD: R(0, 0, 0), fingersE: R(0, 0, 0), neck: R(0, 0, 0), waist: R(0, 0, 0), glow: 1, fx: { stamp: 0, holo: 0, orbit: 0 } } },
      { t: 4.2, ease: 'out', pose: { shoulderD: R(0, 0, 0), shoulderE: R(0, 0, 0) } },
    ],
  },
  escudo: {
    id: 'escudo', label: 'Escudo: a proteção da ofensiva se forma em volta dele', short: 'Escudo', duration: 3.6,
    props: ['shield'],
    when: 'Uma proteção cobriu o dia sem estudo: o escudo hexagonal aparece e a sequência continua.',
    beats: [{ t: 0.5, label: 'cruza os braços' }, { t: 0.95, label: 'abre o escudo' }, { t: 1.8, label: 'segura' }, { t: 3.0, label: 'dissolve' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.5, ease: 'inOut', pose: { crouch: 0.18, shoulderD: R(-72, 0, 30), shoulderE: R(-72, 0, -30), wristD: R(0, 0, 20), wristE: R(0, 0, -20), neck: R(14, 0, 0), waist: R(8, 0, 0), squash: 0.03 } },
      { t: 0.95, ease: 'backBig', pose: { crouch: 0, lift: 0.1, shoulderD: R(-24, 0, -112), shoulderE: R(-24, 0, 112), wristD: R(0, 0, -10), wristE: R(0, 0, 10), neck: R(-10, 0, 0), waist: R(-6, 0, 0), squash: -0.03, glow: 2.6, fx: { shield: 1 } } },
      { t: 1.25, ease: 'in', pose: { lift: 0, crouch: 0.08, squash: 0 } },
      { t: 1.8, ease: 'inOut', pose: { crouch: 0, neck: R(-6, -10, 0), shoulderD: R(-20, 0, -100), shoulderE: R(-20, 0, 100) } },
      { t: 2.5, ease: 'inOut', pose: { neck: R(-4, 10, 0), shoulderD: R(0, 0, -24), shoulderE: R(0, 0, 24), glow: 1.6, fx: { shield: 0.85 } } },
      { t: 3.1, ease: 'inOut', pose: { fx: { shield: 0 }, glow: 1, neck: R(0, 0, 0), waist: R(0, 0, 0) } },
      { t: 3.6, ease: 'out', pose: { shoulderD: R(0, 0, 0), shoulderE: R(0, 0, 0), wristD: R(0, 0, 0), wristE: R(0, 0, 0) } },
    ],
  },
  deploy: {
    id: 'deploy', label: 'Deploy: ele é montado por varredura e aterrissa acenando', short: 'Deploy', duration: 3.4,
    props: ['reveal'],
    when: 'Abertura do app ou boas-vindas: o Zolack aparece linha a linha, como um deploy, e acena.',
    beats: [{ t: 0.1, label: 'varredura' }, { t: 1.3, label: 'aterrissa' }, { t: 1.55, label: 'absorve' }, { t: 2.2, label: 'acena' }],
    keys: [
      { t: 0, pose: { lift: 0.5, fx: { reveal: 0 }, shoulderD: R(0, 0, -18), shoulderE: R(0, 0, 18), glow: 0.3 } },
      { t: 1.2, ease: 'linear', pose: { fx: { reveal: 1 }, lift: 0.35 } },
      { t: 1.4, ease: 'in', pose: { lift: 0, glow: 1 } },
      { t: 1.6, ease: 'out', pose: { crouch: 0.3, squash: 0.05, shoulderD: R(0, 0, -34), shoulderE: R(0, 0, 34), neck: R(10, 0, 0) } },
      { t: 1.95, ease: 'back', pose: { crouch: 0, squash: 0, neck: R(-6, 8, 4), glow: 2.6, shoulderD: R(0, 0, -8), shoulderE: R(-10, 0, 148) } },
      ...waving(1.95, 3),
      { t: 3.4, ease: 'inOut', pose: { shoulderE: R(0, 0, 0), shoulderD: R(0, 0, 0), wristE: R(0, 0, 0), fingersE: R(0, 0, 0), neck: R(0, 0, 0), glow: 1 } },
    ],
  },
  bug: {
    id: 'bug', label: 'Pega o bug: um inseto voa até ele e é capturado', short: 'Pega o bug', duration: 3.8,
    props: ['bug', 'stamp'], stamp: 'BUG CAPTURADO',
    when: 'Erro encontrado: o bug passa voando, o Zolack acompanha com a lente e fecha as mãos sobre ele.',
    beats: [{ t: 0.6, label: 'percebe' }, { t: 1.3, label: 'prepara' }, { t: 1.7, label: 'captura' }, { t: 2.2, label: 'examina' }, { t: 3.0, label: 'solta o check' }],
    keys: [
      { t: 0, pose: { fx: { bug: 0 }, neck: R(0, 34, 0) } },
      { t: 0.6, ease: 'inOut', pose: { fx: { bug: 0.35 }, neck: R(-8, 30, 6), focus: 1.4, glow: 2 } },
      { t: 1.3, ease: 'inOut', pose: { fx: { bug: 0.82 }, neck: R(6, 8, 0), crouch: 0.2, shoulderD: R(-30, 0, -72), shoulderE: R(-30, 0, 72), waist: R(8, 4, 0), squash: 0.03 } },
      { t: 1.68, ease: 'snap', pose: { fx: { bug: 1, catch: 1 }, crouch: 0.08, shoulderD: R(-84, 0, 16), shoulderE: R(-84, 0, -16), wristD: R(0, 0, 14), wristE: R(0, 0, -14), neck: R(14, 0, 0), squash: -0.03 } },
      { t: 2.2, ease: 'inOut', pose: { crouch: 0, shoulderD: R(-104, 0, 12), shoulderE: R(-104, 0, -12), neck: R(6, 0, 0), waist: R(-4, 0, 0), focus: 1.8, glow: 2.6, squash: 0 } },
      { t: 3.0, ease: 'back', pose: { shoulderD: R(-50, 0, -50), shoulderE: R(-50, 0, 50), wristD: R(0, 0, -20), wristE: R(0, 0, 20), fingersD: R(-30, 0, 0), fingersE: R(-30, 0, 0), neck: R(-8, 0, 0), fx: { stamp: 1 } } },
      { t: 3.8, ease: 'inOut', pose: { shoulderD: R(0, 0, 0), shoulderE: R(0, 0, 0), wristD: R(0, 0, 0), wristE: R(0, 0, 0), fingersD: R(0, 0, 0), fingersE: R(0, 0, 0), neck: R(0, 0, 0), waist: R(0, 0, 0), focus: 1, glow: 1, fx: { stamp: 0 } } },
    ],
  },
  pista: {
    id: 'pista', label: 'Pista: inclina, foca a lente e aponta', short: 'Pista', duration: 3.4,
    when: 'Dica: ele se inclina, foca a lente e aponta para o lado onde está a pista.',
    beats: [{ t: 0.35, label: 'antecipação' }, { t: 0.9, label: 'inclina' }, { t: 1.25, label: 'foca a lente' }, { t: 1.6, label: 'aponta' }, { t: 2.9, label: 'volta ao repouso' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.35, ease: 'inOut', pose: { waist: R(-7, -4, 0), neck: R(-10, -6, 0), crouch: 0.05, shoulderE: R(8, 0, 6), shoulderD: R(6, 0, -4) } },
      { t: 0.9, ease: 'back', pose: { waist: R(16, 10, -5), neck: R(14, 22, -6), crouch: 0.12, shoulderD: R(-8, 0, -10), wristD: R(0, 0, 8) } },
      { t: 1.25, ease: 'backBig', pose: { focus: 1.75, glow: 2.6, neck: R(18, 28, -8) } },
      { t: 1.6, ease: 'back', pose: { shoulderE: R(-62, 18, 52), wristE: R(0, 0, -18), fingersE: R(-30, 0, 0), waist: R(14, 16, -4) } },
      { t: 2.0, ease: 'inOut', pose: { neck: R(10, 26, -4), shoulderE: R(-58, 18, 50) } },
      { t: 2.35, ease: 'inOut', pose: { neck: R(16, 28, -6), focus: 1.6, glow: 2.2 } },
      { t: 2.9, ease: 'inOut', pose: { waist: R(2, 0, 0), neck: R(0, 0, 0), crouch: 0.03, focus: 1, glow: 1, shoulderE: R(0, 0, 4), wristE: R(0, 0, 0), fingersE: R(0, 0, 0), shoulderD: R(0, 0, 0), wristD: R(0, 0, 0) } },
      { t: 3.4, ease: 'out', pose: { waist: R(0, 0, 0), crouch: 0, shoulderE: R(0, 0, 0) } },
    ],
  },
  marco: {
    id: 'marco', label: 'Marco: flexiona, ganha impulso e abre os braços', short: 'Marco', duration: 3.0,
    props: ['braces'],
    when: 'Marco de ofensiva (7, 14, 30, 50, 100, 365 dias): salto com antecipação e chaves de código explodindo.',
    beats: [{ t: 0.5, label: 'flexiona' }, { t: 0.82, label: 'impulso' }, { t: 1.08, label: 'abre os braços' }, { t: 1.42, label: 'aterrissa' }, { t: 2.5, label: 'acomoda' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.5, ease: 'inOut', pose: { crouch: 0.42, waist: R(16, 0, 0), neck: R(12, 0, 0), shoulderD: R(34, 0, -8), shoulderE: R(34, 0, 8), squash: 0.04 } },
      { t: 0.62, ease: 'linear', pose: { crouch: 0.46, squash: 0.05 } },
      { t: 0.82, ease: 'snap', pose: { crouch: 0, lift: 0.62, waist: R(-10, 0, 0), neck: R(-14, 0, 0), shoulderD: R(-10, 0, -118), shoulderE: R(-10, 0, 118), wristD: R(0, 0, -14), wristE: R(0, 0, 14), fingersD: R(-26, 0, 0), fingersE: R(-26, 0, 0), squash: -0.05, glow: 2.4, fx: { burst: 1 } } },
      { t: 1.08, ease: 'out', pose: { lift: 0.92, shoulderD: R(-6, 0, -132), shoulderE: R(-6, 0, 132), squash: -0.02, focus: 1.35 } },
      { t: 1.42, ease: 'in', pose: { lift: 0, crouch: 0.3, waist: R(10, 0, 0), neck: R(6, 0, 0), shoulderD: R(0, 0, -96), shoulderE: R(0, 0, 96), squash: 0.05 } },
      { t: 1.7, ease: 'back', pose: { crouch: 0.02, waist: R(-4, 0, 0), neck: R(-8, 0, 0), shoulderD: R(-4, 0, -108), shoulderE: R(-4, 0, 108), squash: 0, glow: 2 } },
      { t: 2.05, ease: 'inOut', pose: { neck: R(-4, 8, 4), crouch: 0.06 } },
      { t: 2.5, ease: 'inOut', pose: { crouch: 0, neck: R(0, 0, 0), waist: R(0, 0, 0), shoulderD: R(0, 0, -20), shoulderE: R(0, 0, 20), wristD: R(0, 0, 0), wristE: R(0, 0, 0), fingersD: R(0, 0, 0), fingersE: R(0, 0, 0), focus: 1, glow: 1 } },
      { t: 3.0, ease: 'out', pose: { shoulderD: R(0, 0, 0), shoulderE: R(0, 0, 0) } },
    ],
  },
  aceno: {
    id: 'aceno', label: 'Aceno: oi rápido com a lente piscando', short: 'Aceno', duration: 2.4,
    when: 'Tela Aprender: cumprimento curto, sem roubar a atenção do bloco da ofensiva.',
    beats: [{ t: 0.4, label: 'ergue' }, { t: 1.2, label: 'acena' }, { t: 2.0, label: 'desce' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.4, ease: 'back', pose: { shoulderE: R(-10, 0, 148), neck: R(-4, 8, 4), glow: 2.2, waist: R(0, 6, 0) } },
      ...waving(0.4, 3),
      { t: 1.75, ease: 'inOut', pose: { glow: 1 } },
      { t: 2.4, ease: 'inOut', pose: { shoulderE: R(0, 0, 0), wristE: R(0, 0, 0), fingersE: R(0, 0, 0), neck: R(0, 0, 0), waist: R(0, 0, 0) } },
    ],
  },
  repouso: {
    id: 'repouso', label: 'Repouso: respiração', short: 'Repouso', duration: 3.2, loop: true,
    when: 'Fundo de telas calmas: respiração leve e brilho da lente.',
    beats: [],
    keys: [
      { t: 0, pose: {} },
      { t: 1.6, ease: 'inOut', pose: { waist: R(-1.5, 0, 0), neck: R(-2, 3, 0), shoulderD: R(0, 0, -2.5), shoulderE: R(0, 0, 2.5), glow: 1.25 } },
      { t: 3.2, ease: 'inOut', pose: { waist: R(0, 0, 0), neck: R(0, 0, 0), shoulderD: R(0, 0, 0), shoulderE: R(0, 0, 0), glow: 1 } },
    ],
  },
};

/** Ordem de exibição no teatro do Zolack (as cenas de programação primeiro). */
export const CLIP_ORDER: ClipId[] = ['raio', 'varredura', 'compilar', 'bug', 'escudo', 'deploy', 'marco', 'pista', 'aceno', 'repouso'];
