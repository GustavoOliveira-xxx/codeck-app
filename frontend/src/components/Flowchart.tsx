import { pick, type LocText } from '../lib/loc';
import { useI18n } from '../i18n';

export type FlowNode = { id: string; kind: string; label: LocText; slot?: boolean };
export type FlowEdge = { from: string; to: string; label?: LocText };

/** Fluxograma acessível: nós em ordem com setas e lista textual das ligações. */
export function Flowchart({ nodes, edges, slotText, caption }: { nodes: FlowNode[]; edges: FlowEdge[]; slotText?: (id: string) => string | undefined; caption?: string }) {
  const { lang, t } = useI18n();
  const label = (n: FlowNode) => (n.slot ? slotText?.(n.id) || `[ ${t('ex.slot')} ]` : pick(n.label, lang));
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  return (
    <figure className="card" style={{ background: 'var(--surface-2)' }} aria-label={caption || 'Fluxograma'}>
      <ol className="flow" style={{ listStyle: 'none', padding: 0 }}>
        {nodes.map((n, i) => (
          <li key={n.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div className={`flow-node ${n.kind}${n.slot ? ' slot' : ''}`}>{label(n)}</div>
            {i < nodes.length - 1 && <div className="flow-arrow" aria-hidden="true">↓</div>}
          </li>
        ))}
      </ol>
      <details className="flow-edges">
        <summary>{lang === 'en' ? 'Connections' : 'Ligações'}</summary>
        <ul>{edges.map((e, i) => <li key={i}>{label(byId[e.from])} → {label(byId[e.to])}{e.label ? ` (${pick(e.label, lang)})` : ''}</li>)}</ul>
      </details>
      {caption && <figcaption className="small muted">{caption}</figcaption>}
    </figure>
  );
}
