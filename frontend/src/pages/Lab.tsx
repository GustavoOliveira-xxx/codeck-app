import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { runJavaScript, runSql, type RunResult } from '../lib/browserRunners';
import { CodeEditor } from '../components/CodeEditor';

type LangDef = { id: string; label: string; mode: 'browser' | 'remote' | 'preview'; sample: string; stdin?: string; setup?: string };
const LANGS: LangDef[] = [
  { id: 'javascript', label: 'JavaScript', mode: 'browser', sample: 'const nomes = ["Ana", "Bia", "Caio"];\nfor (const n of nomes) console.log(`Olá, ${n}!`);' },
  { id: 'python', label: 'Python', mode: 'remote', sample: 'nome = input()\nprint(f"Olá, {nome}!")\nprint(sum(range(1, 11)))', stdin: 'CodeCK' },
  { id: 'java', label: 'Java', mode: 'remote', sample: 'import java.util.*;\n\npublic class Main {\n  public static void main(String[] args) {\n    List<Integer> n = List.of(3, 1, 2);\n    System.out.println(n.stream().sorted().toList());\n  }\n}' },
  { id: 'c', label: 'C', mode: 'remote', sample: '#include <stdio.h>\n\nint main(void) {\n  int soma = 0;\n  for (int i = 1; i <= 10; i++) soma += i;\n  printf("%d\\n", soma);\n  return 0;\n}' },
  { id: 'cpp', label: 'C++', mode: 'remote', sample: '#include <iostream>\n#include <vector>\n\nint main() {\n  std::vector<int> v{1, 2, 3};\n  for (int x : v) std::cout << x * 2 << "\\n";\n}' },
  { id: 'csharp', label: 'C#', mode: 'remote', sample: 'var nums = new List<int> { 5, 3, 8 };\nConsole.WriteLine(nums.Max());' },
  { id: 'typescript', label: 'TypeScript', mode: 'remote', sample: 'type Pessoa = { nome: string; idade: number };\nconst p: Pessoa = { nome: "Ana", idade: 30 };\nconsole.log(`${p.nome} tem ${p.idade} anos`);' },
  { id: 'sql', label: 'SQL (SQLite)', mode: 'browser', sample: 'SELECT nome, idade FROM pessoas WHERE idade >= 18 ORDER BY nome;', setup: "CREATE TABLE pessoas (nome TEXT, idade INT);\nINSERT INTO pessoas VALUES ('Ana', 30), ('Bia', 17), ('Caio', 22);" },
  { id: 'html', label: 'HTML + CSS', mode: 'preview', sample: '<!doctype html>\n<html lang="pt-BR">\n<head>\n  <style>\n    h1 { color: #6d28d9; }\n  </style>\n</head>\n<body>\n  <h1>Olá, CodeCK!</h1>\n  <p>Edite e veja a prévia.</p>\n</body>\n</html>' },
];

function load(key: string, fallback: string) { try { return sessionStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function save(key: string, v: string) { try { sessionStorage.setItem(key, v); } catch { /* ignora */ } }

export default function Lab() {
  const { t } = useI18n();
  const [langId, setLangId] = useState(() => load('codeck.lab.lang', 'javascript'));
  const def = LANGS.find((l) => l.id === langId) || LANGS[0];
  const [code, setCode] = useState(() => load(`codeck.lab.code.${def.id}`, def.sample));
  const [stdin, setStdin] = useState(def.stdin || '');
  const [setup, setSetup] = useState(def.setup || '');
  const [out, setOut] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    save('codeck.lab.lang', def.id);
    setCode(load(`codeck.lab.code.${def.id}`, def.sample)); setStdin(def.stdin || ''); setSetup(def.setup || ''); setOut(null); setPreview('');
  }, [langId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { save(`codeck.lab.code.${def.id}`, code); }, [code, def.id]);

  const run = async () => {
    setRunning(true); setOut(null);
    try {
      if (def.mode === 'preview') { setPreview(code); return; }
      if (def.id === 'javascript') setOut(await runJavaScript(code, stdin));
      else if (def.id === 'sql') setOut(await runSql(setup, code));
      else setOut(await api('/api/lab/run', { method: 'POST', body: { language: def.id, source: code, stdin } }));
    } catch {
      setOut({ status: 'UNAVAILABLE', stdout: '', stderr: t('lab.unavailable'), durationMs: 0 });
    } finally { setRunning(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* sem permissão */ } };

  return (
    <div className="stack">
      <h1>{t('lab.title')}</h1>
      <p className="small muted">{t('lab.note')}</p>
      <div className="row">
        <div className="field" style={{ minWidth: 200 }}>
          <label htmlFor="lab-lang">{t('lab.language')}</label>
          <select id="lab-lang" value={langId} onChange={(e) => setLangId(e.target.value)}>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
        </div>
        <span className="badge brand">{def.mode === 'remote' ? t('lab.remote') : t('lab.local')}</span>
      </div>
      <div className="grid cols-2">
        <div className="stack">
          {def.id === 'sql' && <div className="field"><label htmlFor="lab-setup">{t('lab.setup')}</label><textarea id="lab-setup" value={setup} onChange={(e) => setSetup(e.target.value)} /></div>}
          <CodeEditor value={code} onChange={setCode} language={def.id} label={`${t('lab.title')}: ${def.label}`} onSubmit={run} minHeight={260} />
          <div className="row">
            <button className="btn" onClick={run} disabled={running}>{running ? t('lab.running') : t('lab.run')}</button>
            <button className="btn ghost" onClick={copy}>{copied ? t('common.copied') : t('lab.copy')}</button>
            <button className="btn ghost" onClick={() => setCode(def.sample)}>{t('lab.reset')}</button>
          </div>
        </div>
        <div className="stack">
          {def.mode !== 'preview' && def.id !== 'sql' && <div className="field"><label htmlFor="lab-stdin">{t('lab.stdin')}</label><textarea id="lab-stdin" value={stdin} onChange={(e) => setStdin(e.target.value)} style={{ minHeight: 70 }} /></div>}
          {def.mode === 'preview' ? (
            <div><h2>{t('lab.preview')}</h2><iframe title={t('lab.preview')} sandbox="" srcDoc={preview} style={{ width: '100%', minHeight: 320, border: '1px solid var(--border)', borderRadius: 10, background: '#fff' }} /></div>
          ) : (
            <div>
              <h2>{t('lab.output')} {out && <span className={`badge ${out.status === 'OK' ? 'ok' : ''}`}>{out.status}{out.durationMs ? ` · ${out.durationMs} ms` : ''}</span>}</h2>
              <pre className="output" aria-live="polite">{out ? out.stdout + (out.stderr ? `\n${out.stderr}` : '') : ''}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
