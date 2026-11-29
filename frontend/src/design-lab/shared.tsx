import { Markdown } from '../components/Markdown';
import { LESSON, pt } from './engine';

export { Markdown };

/** Separa comentários de fim de linha do exemplo em anotações numeradas (código anotado). */
export function annotate(code: string) {
  const notes: { n: number; text: string }[] = [];
  const lines = code.split('\n').map((l) => {
    const m = l.match(/^(.*?\S)\s+\/\/\s*(.+)$/);
    if (!m) return { code: l, note: null as number | null };
    notes.push({ n: notes.length + 1, text: m[2] });
    return { code: m[1], note: notes.length };
  });
  return { lines, notes };
}

export const exampleBlock = () => LESSON.content.find((b: any) => b.type === 'code');
export const flowBlock = () => LESSON.content.find((b: any) => b.type === 'flowchart');
export const textBlocks = () => LESSON.content.filter((b: any) => b.type === 'text');
export const tipBlock = () => LESSON.content.find((b: any) => b.type === 'tip');
export const analogyBlock = () => LESSON.content.find((b: any) => b.type === 'analogy');

export function Text({ body }: { body: any }) { return <Markdown text={pt(body)} />; }

/** Imagens estáticas renderizadas do modelo 3D oficial do Zolack (assets/brand/Zolack.glb). */
export function Zolack3D({ view, alt, className, width, height }: { view: 'full' | 'bust' | 'visor' | 'full-sm'; alt: string; className?: string; width: number; height: number }) {
  return <img className={className} src={`${import.meta.env.BASE_URL}zolack3d/zolack-${view}.webp`} alt={alt} width={width} height={height} decoding="async" />;
}

/** Resumo de uma linha do resultado, usado na tela Aprender ("onde parei"). */
export const LAST_RESULT = 'Última conferência: 2 de 3 testes. Na volta i = 15 saiu "Fizz" no lugar de "FizzBuzz".';
export const LAST_SEEN = 'ontem, 21:40';

/** Rola até o elemento dentro da moldura do dispositivo (ou da janela, no modo tela cheia), sem mover a página do lab. */
export function scrollWithin(el: HTMLElement | null, offset = 8) {
  if (!el) return;
  const vp = el.closest('.dl-viewport:not(.dl-viewport-full)') as HTMLElement | null;
  if (!vp) { window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset }); return; }
  const scale = vp.getBoundingClientRect().width / vp.offsetWidth || 1;
  vp.scrollTop += (el.getBoundingClientRect().top - vp.getBoundingClientRect().top) / scale - offset;
}

/** Largura útil da proposta (moldura ou janela), para decisões de layout feitas em script. */
export function containerWidth(el: HTMLElement | null) {
  const vp = el?.closest('.dl-viewport') as HTMLElement | null;
  return vp ? vp.clientWidth : window.innerWidth;
}
