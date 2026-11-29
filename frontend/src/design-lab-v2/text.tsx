import { Fragment, type ReactNode } from 'react';
import { LESSON, pt } from './engine';

/** Markdown mínimo do contrato de conteúdo: parágrafos, listas com "- ", **negrito** e `código`. */
export function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((p, i) => {
    if (p.startsWith('`')) return <code key={i}>{p.slice(1, -1)}</code>;
    if (p.startsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

export function Md({ body, className }: { body: any; className?: string }) {
  const blocks: string[] = String(pt(body)).split(/\n\n+/);
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        const lines: string[] = b.split('\n');
        if (lines.every((l) => l.startsWith('- '))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
        if (lines.some((l) => l.startsWith('- '))) {
          const head = lines.filter((l) => !l.startsWith('- '));
          const items = lines.filter((l) => l.startsWith('- '));
          return <Fragment key={i}><p>{inline(head.join(' '))}</p><ul>{items.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul></Fragment>;
        }
        return <p key={i}>{inline(b)}</p>;
      })}
    </div>
  );
}

export const BLOCKS: any[] = LESSON.content;
export const textBlocks = () => BLOCKS.filter((b) => b.type === 'text');
export const codeBlock = () => BLOCKS.find((b) => b.type === 'code');
export const analogyBlock = () => BLOCKS.find((b) => b.type === 'analogy');
export const tipBlock = () => BLOCKS.find((b) => b.type === 'tip');

/** Anotações do esqueleto de exemplo (linha → nota), usadas pelo Manual. */
export const SKELETON_NOTES: Record<number, string> = {
  1: 'Declaração, não elemento: liga o modo padrão de renderização.',
  2: 'lang informa o idioma principal; leitores de tela usam para a pronúncia.',
  3: 'Começa o head: informações sobre a página, que não aparecem nela.',
  4: 'Primeiro item do head, para acentos aparecerem certos.',
  6: 'Nome da aba, dos favoritos e dos resultados de busca.',
  8: 'Começa o body: tudo o que a pessoa vê na tela.',
};
