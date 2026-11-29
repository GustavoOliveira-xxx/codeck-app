import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorView, keymap, Decoration, type DecorationSet, gutter, GutterMarker } from '@codemirror/view';
import { EditorState, StateEffect, StateField, RangeSet, EditorSelection } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';

export type EditorTheme = 'paper' | 'bench' | 'workshop';
export type LabEditorHandle = { jumpTo: (line: number) => void; focus: () => void };

// Destaque da linha que merece revisão (fundo + marcador na margem, perceptível também sem cor).
const setReview = StateEffect.define<number | null>();
class ReviewMarker extends GutterMarker { toDOM() { const s = document.createElement('span'); s.className = 'cm-review-mark'; s.textContent = '▸'; s.setAttribute('aria-hidden', 'true'); return s; } }
const reviewField = StateField.define<{ deco: DecorationSet; line: number | null }>({
  create: () => ({ deco: Decoration.none, line: null }),
  update(v, tr) {
    let line = v.line;
    for (const e of tr.effects) if (e.is(setReview)) line = e.value;
    if (line == null || line < 1 || line > tr.state.doc.lines) return { deco: Decoration.none, line: null };
    const from = tr.state.doc.line(line).from;
    return { deco: Decoration.set([Decoration.line({ class: 'cm-review-line', attributes: { 'data-review': 'true' } }).range(from)]), line };
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});
const reviewGutter = gutter({
  class: 'cm-review-gutter',
  markers: (view) => {
    const v = view.state.field(reviewField);
    if (v.line == null) return RangeSet.empty;
    return RangeSet.of([new ReviewMarker().range(view.state.doc.line(v.line).from)]);
  },
});

const THEMES: Record<EditorTheme, any[]> = {
  paper: [
    EditorView.theme({
      '&': { background: '#fffdf8', color: '#1d1a16', fontSize: '15px' },
      '.cm-content': { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', padding: '14px 0', lineHeight: '1.7', fontVariantLigatures: 'none' },
      '.cm-gutters': { background: '#fffdf8', color: '#7a6f61', border: 'none', borderRight: '1px solid #d9d0c2' },
      '.cm-activeLine': { background: '#f6f0e4' }, '.cm-activeLineGutter': { background: '#f6f0e4' },
      '.cm-review-line': { background: '#efe4ff', boxShadow: 'inset 3px 0 0 #3b1d6e' },
      '.cm-review-mark': { color: '#3b1d6e', fontWeight: '700' },
      '&.cm-focused': { outline: '3px solid #0a66d6', outlineOffset: '2px' },
      '.cm-cursor': { borderLeftColor: '#1d1a16', borderLeftWidth: '2px' },
    }),
    syntaxHighlighting(HighlightStyle.define([
      { tag: t.keyword, color: '#5b2a86', fontWeight: '600' }, { tag: [t.string, t.special(t.string)], color: '#7a3b00' },
      { tag: t.number, color: '#0f5f45' }, { tag: t.comment, color: '#6b6150', fontStyle: 'italic' }, { tag: t.function(t.variableName), color: '#1b3f8a' },
    ])),
  ],
  bench: [
    EditorView.theme({
      '&': { background: '#14161c', color: '#e7e9ee', fontSize: '14px' },
      '.cm-content': { fontFamily: '"JetBrains Mono", ui-monospace, monospace', padding: '10px 0', lineHeight: '1.6', caretColor: '#ffd75e', fontVariantLigatures: 'none' },
      '.cm-gutters': { background: '#14161c', color: '#8b93a7', border: 'none' },
      '.cm-activeLine': { background: '#1d2029' }, '.cm-activeLineGutter': { background: '#1d2029', color: '#e7e9ee' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { background: '#3a4256 !important' },
      '.cm-review-line': { background: '#3a1f24', boxShadow: 'inset 3px 0 0 #ff8a80' },
      '.cm-review-mark': { color: '#ff8a80', fontWeight: '700' },
      '&.cm-focused': { outline: '2px solid #7cb7ff', outlineOffset: '-2px' },
      '.cm-cursor': { borderLeftColor: '#ffd75e', borderLeftWidth: '2px' },
      '.cm-matchingBracket': { background: '#2c3b2c', outline: '1px solid #5f7f5f' },
    }, { dark: true }),
    syntaxHighlighting(HighlightStyle.define([
      { tag: t.keyword, color: '#c9a2ff' }, { tag: [t.string, t.special(t.string)], color: '#a6e3a1' }, { tag: t.number, color: '#ffb38a' },
      { tag: t.comment, color: '#8b93a7', fontStyle: 'italic' }, { tag: [t.variableName, t.propertyName], color: '#e7e9ee' }, { tag: t.function(t.variableName), color: '#8ec7ff' },
      { tag: t.operator, color: '#e7e9ee' }, { tag: t.bool, color: '#ffb38a' },
    ])),
  ],
  workshop: [
    EditorView.theme({
      '&': { background: '#fbf8f2', color: '#14101c', fontSize: '17px' },
      '.cm-content': { fontFamily: '"JetBrains Mono", ui-monospace, monospace', padding: '18px 0', lineHeight: '1.85', fontVariantLigatures: 'none' },
      '.cm-gutters': { background: '#14101c', color: '#d8cfe6', border: 'none', minWidth: '44px' },
      '.cm-activeLine': { background: '#f1ece2' }, '.cm-activeLineGutter': { background: '#2a2236', color: '#fff' },
      '.cm-review-line': { background: '#ffe9a8', boxShadow: 'inset 6px 0 0 #b07d00' },
      '.cm-review-gutter': { background: '#14101c' },
      '.cm-review-mark': { color: '#f2b705', fontWeight: '800', padding: '0 4px' },
      '&.cm-focused': { outline: '3px solid #0a66d6', outlineOffset: '2px' },
      '.cm-cursor': { borderLeftColor: '#14101c', borderLeftWidth: '2px' },
    }),
    syntaxHighlighting(HighlightStyle.define([
      { tag: t.keyword, color: '#5a1e9c', fontWeight: '700' }, { tag: [t.string, t.special(t.string)], color: '#7c3300' },
      { tag: t.number, color: '#0f5f45' }, { tag: t.comment, color: '#5f5670', fontStyle: 'italic' }, { tag: t.function(t.variableName), color: '#123f8f' },
    ])),
  ],
};

type Props = { value: string; onChange: (v: string) => void; theme: EditorTheme; reviewLine: number | null; label: string; onRun?: () => void; minHeight?: number };

/** Editor do lab: tema por proposta, linha a revisar e salto para a linha mantendo o estado (cursor, rolagem, histórico). */
export const LabEditor = forwardRef<LabEditorHandle, Props>(function LabEditor({ value, onChange, theme, reviewLine, label, onRun, minHeight = 220 }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const change = useRef(onChange); change.current = onChange;
  const run = useRef(onRun); run.current = onRun;

  useEffect(() => {
    // Em telas estreitas o código quebra linha: sem rolagem horizontal e leitura mais confortável no celular.
    const narrow = (host.current?.closest('.dl-viewport') as HTMLElement | null ?? document.documentElement).clientWidth < 600;
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup, javascript(), reviewField, reviewGutter, ...THEMES[theme], ...(narrow ? [EditorView.lineWrapping] : []),
          keymap.of([indentWithTab, { key: 'Mod-Enter', run: () => { run.current?.(); return true; } }]),
          EditorView.contentAttributes.of({ 'aria-label': label, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
          EditorView.theme({ '.cm-scroller': { minHeight: minHeight + 'px' } }),
          EditorView.updateListener.of((u) => { if (u.docChanged) change.current(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    v.dispatch({ effects: setReview.of(reviewLine) });
    return () => v.destroy();
  }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => { view.current?.dispatch({ effects: setReview.of(reviewLine) }); }, [reviewLine, value]);

  useImperativeHandle(ref, () => ({
    jumpTo(line: number) {
      const v = view.current; if (!v) return;
      const l = v.state.doc.line(Math.min(Math.max(1, line), v.state.doc.lines));
      const pos = l.from + (l.text.length - l.text.trimStart().length);
      v.dispatch({ selection: EditorSelection.cursor(pos), effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
      v.focus();
    },
    focus() { view.current?.focus(); },
  }), []);

  return <div ref={host} className="lab-editor" />;
});
