import { useEffect, useRef } from 'react';
import { EditorView, keymap, placeholder as ph } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { cpp } from '@codemirror/lang-cpp';
import { sql } from '@codemirror/lang-sql';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';

// Ajustes de contraste (WCAG AA) sobre o realce padrão: tokens que ficavam abaixo de 4,5:1 no fundo claro.
const accessibleHighlight = HighlightStyle.define([
  { tag: [tags.special(tags.string), tags.regexp], color: '#9a3412' },
  { tag: tags.invalid, color: '#b42318' },
  { tag: tags.comment, color: '#6b5a00', fontStyle: 'italic' },
]);

function langExt(l: string) {
  switch (l) {
    case 'java': case 'csharp': return java();
    case 'javascript': return javascript();
    case 'typescript': return javascript({ typescript: true });
    case 'python': return python();
    case 'c': case 'cpp': return cpp();
    case 'sql': return sql();
    case 'html': return html();
    case 'css': return css();
    default: return [];
  }
}

/**
 * Editor com realce de sintaxe, indentação, autocompletar básico, atalhos e acesso por teclado.
 * Tab indenta; Esc seguido de Tab sai do editor (padrão do CodeMirror para não prender o foco).
 */
export function CodeEditor({ value, onChange, language, label, onSubmit, minHeight = 200 }: { value: string; onChange: (v: string) => void; language: string; label: string; onSubmit?: () => void; minHeight?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const langComp = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const submitRef = useRef(onSubmit);
  submitRef.current = onSubmit;

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        syntaxHighlighting(accessibleHighlight),
        keymap.of([indentWithTab, { key: 'Mod-Enter', run: () => { submitRef.current?.(); return true; } }]),
        langComp.current.of(langExt(language)),
        ph('// …'),
        EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'true', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
        EditorView.theme({ '&': { minHeight: minHeight + 'px' }, '.cm-scroller': { minHeight: minHeight + 'px' } }),
        EditorView.updateListener.of((u) => { if (u.docChanged) onChangeRef.current(u.state.doc.toString()); }),
      ],
    });
    view.current = new EditorView({ state, parent: host.current });
    return () => { view.current?.destroy(); view.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    view.current?.dispatch({ effects: langComp.current.reconfigure(langExt(language)) });
  }, [language]);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div className="cm-host" ref={host} />;
}
