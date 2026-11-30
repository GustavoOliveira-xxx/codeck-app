import { createContext, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';

/**
 * Catálogo de animações do lab. Cada evento tem vários estilos, escolhidos de forma independente, mais uma
 * intensidade e uma velocidade globais. O movimento reduzido troca todos os estilos por versões paradas que
 * preservam o significado por texto, ícone e estado do controle.
 */
export type AnimEvent = 'press' | 'select' | 'correct' | 'wrong' | 'hint' | 'progress' | 'xp' | 'streak' | 'celebrate' | 'transition' | 'enter' | 'mascot';
export type Level = 'suave' | 'expressivo' | 'exagerado';
export type Anim = { s: Record<AnimEvent, string>; level: Level; speed: number; reduced: boolean };

type Style = { id: string; label: string; detail: string; code?: boolean };
export const CATALOG: { id: AnimEvent; label: string; where: string; styles: Style[] }[] = [
  { id: 'press', label: 'Clique no botão', where: 'Verificar, Continuar, Tentar de novo', styles: [
    { id: 'espesso', label: 'Base espessa', detail: 'A face desce, a sombra encurta e volta com impulso.' },
    { id: 'mola', label: 'Mola', detail: 'Achata ao apertar e estica ao soltar, com quiques.' },
    { id: 'geleia', label: 'Gelatina', detail: 'Balança como gelatina ao soltar.' },
    { id: 'pop', label: 'Pop', detail: 'Encolhe e cresce de volta passando do tamanho.' },
    { id: 'afundar', label: 'Afundar', detail: 'Afunda para dentro, como tecla mecânica.', code: true },
    { id: 'nenhum', label: 'Sem animação', detail: 'Só muda a cor.' },
  ] },
  { id: 'select', label: 'Escolher opção', where: 'Linha do código e correção', styles: [
    { id: 'levantar', label: 'Levantar', detail: 'A opção sobe um pouco e ganha sombra.' },
    { id: 'brilho', label: 'Brilho', detail: 'Um reflexo passa pela opção.' },
    { id: 'pulso', label: 'Pulso', detail: 'Um anel pulsa em volta uma vez.' },
    { id: 'carimbo', label: 'Carimbo', detail: 'A letra da opção entra como carimbo.' },
    { id: 'tecla', label: 'Tecla', detail: 'Afunda e volta como uma tecla.', code: true },
  ] },
  { id: 'correct', label: 'Acerto', where: 'Faixa de resultado', styles: [
    { id: 'faixa', label: 'Faixa sobe', detail: 'A faixa verde sobe com leve ultrapassagem.' },
    { id: 'onda', label: 'Onda verde', detail: 'Uma onda verde se espalha a partir do botão.' },
    { id: 'carimbo', label: 'Carimbo', detail: 'Um carimbo "CORRETO" bate na faixa.' },
    { id: 'compilou', label: 'Compilou', detail: 'Uma linha de terminal digita "build ok".', code: true },
    { id: 'check', label: 'Check desenhado', detail: 'O sinal de certo é desenhado traço a traço.' },
    { id: 'confete', label: 'Confete', detail: 'Faixa sobe e solta confete roxo e dourado.' },
  ] },
  { id: 'wrong', label: 'Erro', where: 'Parte que o estudante pode corrigir', styles: [
    { id: 'balancar', label: 'Balançar', detail: 'Balança curto e ganha anel dourado.' },
    { id: 'tremer', label: 'Tremer forte', detail: 'Balança largo e inclina.' },
    { id: 'glitch', label: 'Glitch', detail: 'Falha de tela com cores separadas.', code: true },
    { id: 'ondulado', label: 'Sublinhado do compilador', detail: 'Ondinha vermelha como no editor de código.', code: true },
    { id: 'anel', label: 'Só o anel', detail: 'Não balança; um anel pulsa em volta.' },
    { id: 'bug', label: 'Bug caminhando', detail: 'Um besourinho anda até a parte errada.', code: true },
  ] },
  { id: 'hint', label: 'Dica', where: 'Caixa de dica', styles: [
    { id: 'lampada', label: 'Lâmpada', detail: 'A lâmpada pisca e acende.' },
    { id: 'holofote', label: 'Holofote', detail: 'O resto escurece por um instante.' },
    { id: 'digitacao', label: 'Digitação', detail: 'O texto aparece letra a letra.', code: true },
    { id: 'scanner', label: 'Scanner', detail: 'Uma linha de leitura passa pela dica.', code: true },
  ] },
  { id: 'progress', label: 'Barra de progresso', where: 'Progresso do módulo', styles: [
    { id: 'liso', label: 'Enche liso', detail: 'Enche de uma vez, suave.' },
    { id: 'brilho', label: 'Enche com brilho', detail: 'Enche e um brilho corre por cima.' },
    { id: 'segmentos', label: 'Segmentos', detail: 'Cada parte estala ao acender.' },
    { id: 'retro', label: 'Carregamento retrô', detail: 'Blocos como barra de terminal [####  ].', code: true },
  ] },
  { id: 'xp', label: 'XP', where: 'Conclusão da aula', styles: [
    { id: 'contagem', label: 'Contagem', detail: 'O número conta de 0 até o total.' },
    { id: 'moedas', label: 'Orbes voando', detail: 'Orbes dourados voam até o XP.' },
    { id: 'saltando', label: 'Número saltando', detail: 'O número entra pulando.' },
  ] },
  { id: 'streak', label: 'Contador da ofensiva', where: 'Quando o dia é garantido', styles: [
    { id: 'rolar', label: 'Rolar', detail: 'O número antigo sobe e o novo entra.' },
    { id: 'chama', label: 'Chama explode', detail: 'O ícone estica, achata e solta faíscas.' },
    { id: 'odometro', label: 'Odômetro', detail: 'Os dígitos giram como um contador mecânico.', code: true },
    { id: 'flare', label: 'Clarão', detail: 'Um anel dourado se expande do ícone.' },
  ] },
  { id: 'celebrate', label: 'Comemoração', where: 'Fim da aula', styles: [
    { id: 'confete', label: 'Confete', detail: 'Explosão de confete roxo e dourado.' },
    { id: 'fogos', label: 'Fogos', detail: 'Fogos de artifício sobem e estouram.' },
    { id: 'chaves', label: 'Chaves voando', detail: 'Símbolos { } </> ; voam do selo.', code: true },
    { id: 'chuva', label: 'Chuva de código', detail: 'Uma chuva colorida de código cai por um instante.', code: true },
    { id: 'raio', label: 'Raios', detail: 'Raios de luz convergem no selo.', code: true },
  ] },
  { id: 'transition', label: 'Troca de tela', where: 'Aprender, aula e conclusão', styles: [
    { id: 'deslizar', label: 'Deslizar', detail: 'A nova tela entra pela direita.' },
    { id: 'desvanecer', label: 'Desvanecer', detail: 'Troca suave por transparência.' },
    { id: 'zoom', label: 'Zoom', detail: 'A nova tela cresce do centro.' },
    { id: 'cortina', label: 'Cortina', detail: 'Uma faixa roxa passa e revela a tela.' },
    { id: 'varredura', label: 'Varredura de código', detail: 'A tela é desenhada de cima para baixo como um scan.', code: true },
  ] },
  { id: 'enter', label: 'Entrada dos elementos', where: 'Cartões e opções', styles: [
    { id: 'cascata', label: 'Cascata', detail: 'Os itens entram um depois do outro.' },
    { id: 'pop', label: 'Pop', detail: 'Os itens surgem crescendo.' },
    { id: 'nenhum', label: 'Sem entrada', detail: 'Tudo já está no lugar.' },
  ] },
  { id: 'mascot', label: 'Entrada do Zolack', where: 'GIF e 3D', styles: [
    { id: 'pular', label: 'Pular para dentro', detail: 'Entra de baixo com um pulo.' },
    { id: 'deslizar', label: 'Deslizar', detail: 'Entra pela lateral.' },
    { id: 'aparecer', label: 'Aparecer', detail: 'Aparece suave, sem deslocamento.' },
  ] },
];

export const LEVELS: { id: Level; label: string; detail: string }[] = [
  { id: 'suave', label: 'Suave', detail: 'Movimentos menores e mais curtos' },
  { id: 'expressivo', label: 'Expressivo', detail: 'Antecipação e impulso claros' },
  { id: 'exagerado', label: 'Exagerado', detail: 'Compressão, quiques e exagero de desenho animado' },
];
export const SPEEDS = [{ id: 0.6, label: 'Lenta' }, { id: 1, label: 'Normal' }, { id: 1.4, label: 'Rápida' }];

export const DEFAULT_ANIM: Anim = {
  s: { press: 'espesso', select: 'levantar', correct: 'faixa', wrong: 'balancar', hint: 'lampada', progress: 'brilho', xp: 'contagem', streak: 'rolar', celebrate: 'confete', transition: 'deslizar', enter: 'cascata', mascot: 'pular' },
  level: 'expressivo', speed: 1, reduced: false,
};

const EVENTS: AnimEvent[] = CATALOG.map((c) => c.id);
const AMP: Record<Level, number> = { suave: 0.55, expressivo: 1, exagerado: 1.6 };

export function encodeAnim(a: Anim) {
  const idx = EVENTS.map((e) => Math.max(0, CATALOG.find((c) => c.id === e)!.styles.findIndex((x) => x.id === a.s[e])).toString(36)).join('');
  return `${idx}.${a.level[0]}${a.speed === 1 ? 'n' : a.speed < 1 ? 'l' : 'r'}${a.reduced ? 'm' : ''}`;
}
export function decodeAnim(v: string | null): Anim | null {
  if (!v) return null;
  const [idx, rest = ''] = v.split('.');
  if (!idx || idx.length !== EVENTS.length) return null;
  const s = { ...DEFAULT_ANIM.s };
  EVENTS.forEach((e, i) => { const st = CATALOG.find((c) => c.id === e)!.styles[parseInt(idx[i], 36)]; if (st) s[e] = st.id; });
  const level: Level = rest[0] === 's' ? 'suave' : rest[0] === 'x' ? 'exagerado' : 'expressivo';
  const speed = rest[1] === 'l' ? 0.6 : rest[1] === 'r' ? 1.4 : 1;
  return { s, level, speed, reduced: rest.includes('m') };
}

/** Atributos que a raiz da prévia recebe: cada evento vira data-a-<evento>; intensidade e velocidade viram variáveis. */
export function animAttrs(a: Anim): Record<string, string> & { style: CSSProperties } {
  const out: Record<string, any> = {};
  for (const e of EVENTS) out[`data-a-${e}`] = a.reduced ? 'reduzido' : a.s[e];
  out['data-level'] = a.reduced ? 'reduzido' : a.level;
  // Compatibilidade com os seletores do lab 2 (data-press, data-correct, data-wrong, data-celebrate).
  const legacy = a.reduced ? 'reduzido' : a.level === 'exagerado' ? 'exagerado' : 'expressivo';
  out['data-press'] = legacy; out['data-correct'] = legacy; out['data-wrong'] = legacy; out['data-celebrate'] = legacy;
  out.style = { '--amp': String(a.reduced ? 0 : AMP[a.level]), '--spd': String(a.speed) } as CSSProperties;
  return out as any;
}

export const AnimContext = createContext<Anim>(DEFAULT_ANIM);
export const useAnim = () => useContext(AnimContext);
/** Atalho: estilo efetivo de um evento ('reduzido' quando o movimento reduzido está ligado). */
export function useStyle(e: AnimEvent) {
  const a = useAnim();
  return a.reduced ? 'reduzido' : a.s[e];
}
/** Compatibilidade com o lab 2: níveis antigos por evento. */
export function useMix() {
  const a = useAnim();
  const l = a.reduced ? 'reduzido' : a.level === 'exagerado' ? 'exagerado' : 'expressivo';
  return { press: l, correct: l, wrong: l, celebrate: l } as const;
}
export const MotionContext = AnimContext;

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
      onPointerLeave={(e) => { if (down) setDown(false); onPointerLeave?.(e); }}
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

/** Explosão de partículas roxas e douradas. */
export function Burst({ count = 22, spread = 1 }: { count?: number; spread?: number }) {
  const a = useAnim();
  if (a.reduced) return null;
  const k = spread * (a.level === 'exagerado' ? 1.3 : a.level === 'suave' ? 0.7 : 1);
  const parts = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
    const dist = (70 + ((i * 37) % 60)) * k;
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist - 20 * k, r: (i * 47) % 360, tone: i % 3, d: (i % 5) * 18 };
  });
  return (
    <span className="burst" aria-hidden="true">
      {parts.map((p, i) => (
        <i key={i} className={`burst-p t${p.tone}`} style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, animationDelay: `${p.d}ms` } as CSSProperties} />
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

/** Contador mecânico: cada dígito gira até o novo valor. */
export function Odometer({ value }: { value: number }) {
  const digits = String(value).split('');
  return (
    <span className="odo" aria-label={String(value)}>
      {digits.map((d, i) => (
        <span key={`${digits.length}-${i}`} className="odo-d" aria-hidden="true">
          <span className="odo-strip" style={{ transform: `translateY(-${Number(d) * 10}%)` }}>{'0123456789'.split('').map((x) => <span key={x}>{x}</span>)}</span>
        </span>
      ))}
    </span>
  );
}

/** Número que conta de 0 (ou do valor anterior) até o alvo. */
export function CountUp({ to, from = 0, ms = 700, run = true }: { to: number; from?: number; ms?: number; run?: boolean }) {
  const a = useAnim();
  const [v, setV] = useState(a.reduced || !run ? to : from);
  useEffect(() => {
    if (a.reduced || !run) { setV(to); return; }
    const start = performance.now(), dur = ms / a.speed;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, run]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{v}</>;
}

/** Texto que aparece letra a letra (estilo digitação). */
export function Typewriter({ text, cps = 60, run = true }: { text: string; cps?: number; run?: boolean }) {
  const a = useAnim();
  const [n, setN] = useState(a.reduced || !run ? text.length : 0);
  useEffect(() => {
    if (a.reduced || !run) { setN(text.length); return; }
    setN(0);
    const id = setInterval(() => setN((x) => { if (x >= text.length) { clearInterval(id); return x; } return x + 2; }), 1000 / (cps * a.speed) * 2);
    return () => clearInterval(id);
  }, [text, run]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="tw">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, n)}{n < text.length && <i className="tw-caret" />}</span>
    </span>
  );
}
