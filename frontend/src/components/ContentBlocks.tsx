import { useI18n } from '../i18n';
import { pick } from '../lib/loc';
import { CodeBlock } from './CodeBlock';
import { Flowchart } from './Flowchart';
import { Markdown } from './Markdown';

export function ContentBlocks({ blocks }: { blocks: any[] }) {
  const { lang, t } = useI18n();
  return (
    <div>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'text': return <div key={i}><Markdown text={pick(b.body, lang)} /></div>;
          case 'analogy': return <div key={i} className="block-analogy"><Markdown text={pick(b.body, lang)} /></div>;
          case 'tip': return <div key={i} className="block-tip" role="note"><Markdown text={pick(b.body, lang)} /></div>;
          case 'alternative': return <details key={i} className="alt"><summary>{t('lesson.alternative')}</summary><Markdown text={pick(b.body, lang)} /></details>;
          case 'code': return <CodeBlock key={i} code={b.code} language={b.language} caption={b.caption ? pick(b.caption, lang) : undefined} />;
          case 'flowchart': return <Flowchart key={i} nodes={b.nodes} edges={b.edges || []} caption={b.caption ? pick(b.caption, lang) : undefined} />;
          default: return null;
        }
      })}
    </div>
  );
}
