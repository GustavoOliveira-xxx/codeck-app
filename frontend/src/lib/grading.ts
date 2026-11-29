// Correção offline por hash: a mesma normalização do backend (Answers.java). O resultado offline é feedback de
// estudo; o servidor reconcilia com as regras e a versão corretas ao sincronizar.
export function normText(s: string, caseSensitive: boolean): string {
  const t = (s ?? '').trim().replace(/\s+/g, ' ');
  return caseSensitive ? t : t.toLowerCase();
}

export function normOutput(s: string): string {
  const lines = (s ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map((l) => l.replace(/\s+$/u, ''));
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}

export function canonical(type: string, answer: any): string {
  if (answer === null || answer === undefined) return '';
  switch (type) {
    case 'multiple_choice': return String(answer);
    case 'true_false': return String(Boolean(answer));
    case 'order': return (answer as string[]).join(',');
    case 'match':
    case 'flowchart':
      return Object.keys(answer).sort().map((k) => `${k}=${answer[k]}`).join(',');
    case 'debug': return `${answer.line}:${answer.option}`;
    case 'output': return normOutput(String(answer));
    default: return JSON.stringify(answer);
  }
}

export async function sha256Hex(s: string): Promise<string> {
  const data = new TextEncoder().encode(s);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function checkOffline(ex: any, answer: any): Promise<boolean | null> {
  const key = ex.offlineKey;
  if (!key) return null;
  const id = ex.id;
  if (ex.type === 'fill_blank') {
    const blanks: string[][] = key.blanks || [];
    if (!Array.isArray(answer) || answer.length !== blanks.length) return false;
    for (let i = 0; i < blanks.length; i++) {
      const cs = Boolean(ex.blanks?.[i]?.caseSensitive);
      const h = await sha256Hex(`${id}|${normText(answer[i] ?? '', cs)}`);
      if (!blanks[i].includes(h)) return false;
    }
    return true;
  }
  const h = await sha256Hex(`${id}|${canonical(ex.type, answer)}`);
  return (key.h as string[]).includes(h);
}
