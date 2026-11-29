import { createContext, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

/**
 * Sistema de movimento do lab. Cada evento (clique, acerto, erro, comemoração) tem a própria intensidade, escolhida
 * de forma independente. "Reduzido" tira o deslocamento e preserva o significado por texto, ícone e estado do controle.
 */
export type MotionEvent = 'press' | 'correct' | 'wrong' | 'celebrate';
export type Level = 'reduzido' | 'expressivo' | 'exagerado';
export type Mix = Record<MotionEvent, Level>;

export const EVENTS: { id: MotionEvent; label: string; detail: Record<Level, string> }[] = [
  { id: 'press', label: 'Clique', detail: {
    expressivo: 'A face desce 5 px, a sombra encurta e volta com um impulso curto.',
    exagerado: 'Desce 8 px, achata ao apertar e volta com dois quiques.',
    reduzido: 'Sem deslocamento: a face escurece e ganha contorno enquanto está apertada.',
  } },
  { id: 'correct', label: 'Acerto', detail: {
    expressivo: 'A faixa verde sobe com leve ultrapassagem e o sinal de certo aparece.',
    exagerado: 'A faixa sobe com mais impulso, o certo gira e solta faíscas.',
    reduzido: 'A faixa aparece já no lugar, com texto "Correto" e o ícone de certo.',
  } },
  { id: 'wrong', label: 'Erro', detail: {
    expressivo: 'A parte que você pode corrigir balança curto e recebe um anel pulsante.',
    exagerado: 'Balança mais largo, inclina e pulsa duas vezes antes de parar.',
    reduzido: 'A parte corrigível ganha contorno tracejado e o rótulo "Corrija aqui".',
  } },
  { id: 'celebrate', label: 'Comemoração', detail: {
    expressivo: 'Selo de aula concluída cresce, o XP conta e a ofensiva acende.',
    exagerado: 'Explosão de confete roxo e dourado, selo com quique e Zolack em cena.',
    reduzido: 'Selo, XP e ofensiva aparecem prontos, com o novo total escrito.',
  } },
];

export const LEVELS: { id: Level; label: string }[] = [
  { id: 'expressivo', label: 'Expressivo' },
  { id: 'exagerado', label: 'Exagerado' },
  { id: 'reduzido', label: 'Reduzido' },
];

export const DEFAULT_MIX: Mix = { press: 'expressivo', correct: 'expressivo', wrong: 'expressivo', celebrate: 'exagerado' };
export const REDUCED_MIX: Mix = { press: 'reduzido', correct: 'reduzido', wrong: 'reduzido', celebrate: 'reduzido' };

const CODE: Record<Level, string> = { expressivo: 'e', exagerado: 'x', reduzido: 'r' };
export const encodeMix = (m: Mix) => (['press', 'correct', 'wrong', 'celebrate'] as const).map((k) => CODE[m[k]]).join('');
export function decodeMix(s: string | null): Mix | null {
  if (!s || !/^[exr]{4}$/.test(s)) return null;
  const back: Record<string, Level> = { e: 'expressivo', x: 'exagerado', r: 'reduzido' };
  const [press, correct, wrong, celebrate] = s.split('').map((c) => back[c]);
  return { press, correct, wrong, celebrate };
}

export function motionAttrs(mix: Mix) {
  return { 'data-press': mix.press, 'data-correct': mix.correct, 'data-wrong': mix.wrong, 'data-celebrate': mix.celebrate } as Record<string, string>;
}

export const MotionContext = createContext<Mix>(DEFAULT_MIX);
export const useMix = () => useContext(MotionContext);

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Reinicia uma animação CSS no elemento (remove a classe, força o reflow e devolve). */
export function replay(el: Element | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}

type PressProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'ok' | 'bad' | 'gold' | 'quiet'; wide?: boolean; children: ReactNode; /** Muda para reproduzir um aperto (botões de repetir do lab). */ demoPress?: number };

/**
 * Botão com base espessa. Ao apertar (toque, mouse ou teclado) a face desce e a sombra encurta; ao soltar volta com
 * impulso. O estado apertado é o mesmo para os três meios de entrada, inclusive Espaço e Enter.
 */
export function PressButton({ tone = 'primary', wide, className = '', children, demoPress, onPointerDown, onPointerUp, onPointerLeave, onPointerCancel, onKeyDown, onKeyUp, onBlur, ...rest }: PressProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [down, setDown] = useState(false);
  const release = () => {
    if (!down) return;
    setDown(false);
    replay(ref.current, 'is-release');
  };
  useEffect(() => {
    if (!demoPress) return;
    setDown(true);
    const t = setTimeout(() => { setDown(false); replay(ref.current, 'is-release'); }, 170);
    return () => clearTimeout(t);
  }, [demoPress]);
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      className={`pb pb-${tone}${wide ? ' pb-wide' : ''} ${className}`}
      data-down={down ? '' : undefined}
      onPointerDown={(e) => { if (!rest.disabled && e.button === 0) setDown(true); onPointerDown?.(e); }}
      onPointerUp={(e) => { release(); onPointerUp?.(e); }}
      onPointerLeave={(e) => { if (down) { setDown(false); } onPointerLeave?.(e); }}
      onPointerCancel={(e) => { setDown(false); onPointerCancel?.(e); }}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) setDown(true); onKeyDown?.(e); }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') release(); onKeyUp?.(e); }}
      onBlur={(e) => { setDown(false); onBlur?.(e); }}
      onAnimationEnd={(e) => e.currentTarget.classList.remove('is-release')}
    >
      <span className="pb-face">{children}</span>
    </button>
  );
}

/** Explosão de partículas roxas e douradas (só nas intensidades com movimento). */
export function Burst({ count = 22, spread = 1 }: { count?: number; spread?: number }) {
  const parts = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
    const dist = (70 + ((i * 37) % 60)) * spread;
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist - 20 * spread, r: (i * 47) % 360, tone: i % 3, d: (i % 5) * 18 };
  });
  return (
    <span className="burst" aria-hidden="true">
      {parts.map((p, i) => (
        <i key={i} className={`burst-p t${p.tone}`} style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, animationDelay: `${p.d}ms` } as React.CSSProperties} />
      ))}
    </span>
  );
}

/** Número que troca com rolagem vertical quando muda (contador da ofensiva). */
export function RollingNumber({ value, className = '' }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const [prev, setPrev] = useState<number | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (value === shown) return;
    setPrev(shown);
    setShown(value);
    setN((x) => x + 1);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className={`roll ${className}`}>
      {prev !== null && <span key={`o${n}`} className="roll-old" aria-hidden="true">{prev}</span>}
      <span key={`n${n}`} className={n ? 'roll-new' : ''}>{shown}</span>
    </span>
  );
}
