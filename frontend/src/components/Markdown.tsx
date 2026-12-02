import { Fragment, type ReactNode } from 'react';

export function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    out.push(tok.startsWith('`') ? <code key={`${key}-${i++}`}>{tok.slice(1, -1)}</code> : <strong key={`${key}-${i++}`}>{tok.slice(2, -2)}</strong>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Paragraphs({ text, prefix }: { text: string; prefix: string }) {
  const blocks = text.split(/\n\s*\n/).filter((b) => b.trim());
  return (
    <>
      {blocks.map((b, bi) => {
        const lines = b.split('\n');
        const key = `${prefix}${bi}`;
        if (lines.every((l) => /^\s*[-*] /.test(l))) {
          return <ul key={key}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-*] /, ''), `${key}-${li}`)}</li>)}</ul>;
        }
        return <p key={key}>{lines.map((l, li) => <Fragment key={li}>{li > 0 && <br />}{inline(l, `${key}-${li}`)}</Fragment>)}</p>;
      })}
    </>
  );
}

export function Markdown({ text }: { text: string }) {
  const parts = (text || '').split(/```[^\n]*\n([\s\S]*?)\n?```/);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1
        ? <pre key={i} className="md-code"><code>{part}</code></pre>
        : <Paragraphs key={i} text={part} prefix={`${i}-`} />))}
    </>
  );
}
