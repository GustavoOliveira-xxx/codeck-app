import { useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';

const KEYWORDS = new Set(('abstract async await bool boolean break byte case catch char class const continue def default delete do double elif else enum export extends false final finally float for from function if implements import in int interface lambda let long new None null package pass private protected public return self short static string struct super switch this throw throws true try typedef type var void while with yield SELECT FROM WHERE JOIN LEFT INNER ON GROUP BY ORDER HAVING INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE PRIMARY KEY FOREIGN REFERENCES AND OR NOT NULL AS LIMIT COUNT SUM AVG BEGIN COMMIT ROLLBACK git').split(' '));

/** Realce de sintaxe simples e acessível (o texto continua selecionável e lido normalmente por leitores de tela). */
export function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\/\/[^\n]*|#(?!include)[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]+\b)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index));
    const tok = m[0];
    let cls = '';
    if (tok.startsWith('//') || tok.startsWith('/*') || (tok.startsWith('#') && !tok.startsWith('#include'))) cls = 'tok-c';
    else if (/^["'`]/.test(tok)) cls = 'tok-s';
    else if (/^\d/.test(tok)) cls = 'tok-n';
    else if (KEYWORDS.has(tok)) cls = 'tok-k';
    out.push(cls ? <span key={i++} className={cls}>{tok}</span> : tok);
    last = m.index + tok.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

export function CodeBlock({ code, language, caption, numbered = true }: { code: string; language?: string; caption?: string; numbered?: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* sem permissão */ }
  };
  const lines = code.split('\n');
  return (
    <figure className="codeblock" style={{ margin: '0 0 12px' }}>
      {language && <span className="lang" aria-hidden="true">{language}</span>}
      <button type="button" className="btn small ghost copy" style={{ color: '#fff', borderColor: '#5b4d6e' }} onClick={copy}>{copied ? t('common.copied') : t('common.copy')}</button>
      <pre tabIndex={0} aria-label={language ? `${language}` : undefined}><code className={numbered ? 'lines' : ''}>
        {numbered ? lines.map((l, i) => <span className="ln" key={i}>{highlight(l)}{'\n'}</span>) : highlight(code)}
      </code></pre>
      {caption && <figcaption className="small muted" style={{ padding: '0 14px 10px', color: '#cbbbe8' }}>{caption}</figcaption>}
    </figure>
  );
}
