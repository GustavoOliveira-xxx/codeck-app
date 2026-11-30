import { Icon } from '../design-lab/icons';
import type { Demo, Moment } from './engine';
import { FreezeIcon, StreakIcon, type StreakState } from './StreakIcon';
import { SCENARIOS, plural, type ScenarioId } from './streak';

export function StreakSim({ demo, go }: { demo: Demo; go: (m: Moment) => void }) {
  const { state: s, streak: st, actions } = demo;
  const run = (id: ScenarioId) => {
    actions.setScenario(id);
    if (id === 'primeira' || id === 'segunda' || id === 'marco') setTimeout(() => go('correct'), 0);
  };
  const sizes = [16, 20, 24, 32, 48];
  const states: { id: StreakState; label: string }[] = [
    { id: 'active', label: 'Hoje garantido' }, { id: 'pending', label: 'Hoje pendente' }, { id: 'frozen', label: 'Dia coberto por proteção' },
    { id: 'milestone', label: 'Marco' }, { id: 'off', label: 'Sem sequência' },
  ];
  return (
    <section className="of" aria-label="Simulador da ofensiva">
      <p className="lab-lead">Os dados são de demonstração e ficam só nesta página; o cálculo é o mesmo do backend (2 proteções no máximo, uma consumida por dia sem estudo, reposição a cada 7 dias estudados). Escolha um cenário: a prévia acima vai para o ponto certo e você termina a ação.</p>
      <div className="of-grid">
        {SCENARIOS.map((sc, i) => (
          <article key={sc.id} className="of-card" data-on={s.scenario === sc.id ? '' : undefined}>
            <h3><span aria-hidden="true">{i + 1}</span> {sc.label}</h3>
            <p>{sc.detail}</p>
            <button type="button" className="lab-btn lab-btn-strong" onClick={() => run(sc.id)} aria-pressed={s.scenario === sc.id}>
              <Icon name="play" size={16} /> Simular
            </button>
            {(sc.id === 'primeira' || sc.id === 'segunda' || sc.id === 'marco') && <p className="of-step">Depois, toque em <strong>Continuar</strong> na faixa verde.</p>}
          </article>
        ))}
      </div>
      <div className="of-status" aria-live="polite">
        <p><strong>Agora:</strong> {plural(s.shownStreak, 'dia', 'dias')} · {st.studiedToday && s.pendingStreak === null ? 'hoje garantido' : 'hoje pendente'} · recorde {plural(Math.max(st.best, s.shownStreak), 'dia', 'dias')} · {st.freezes} de 2 proteções · {s.lessonsToday} {s.lessonsToday === 1 ? 'aula' : 'aulas'} hoje · marcos já comemorados: {s.celebrated.join(', ')}</p>
        <div className="of-actions">
          <button type="button" className="lab-btn" onClick={() => actions.extraLesson()}><Icon name="check" size={16} /> Concluir outra aula hoje</button>
          <button type="button" className="lab-btn" onClick={() => actions.panel(true)}><StreakIcon state="active" size={16} /> Abrir histórico</button>
        </div>
        <p className="of-hint">"Concluir outra aula hoje" mostra a regra do marco: depois da comemoração dos 30 dias, a segunda aula soma XP e só confirma o dia.</p>
      </div>
      <div className="of-icons">
        <h3>Ícone da ofensiva</h3>
        <p className="lab-lead">Chama com o prompt de terminal recortado. Os estados mudam de forma, não só de cor: cheio, vazado e tracejado, dentro do escudo, com raios, riscado.</p>
        <table className="of-table">
          <caption className="sr-only">Estados do ícone em vários tamanhos</caption>
          <thead><tr><th scope="col">Estado</th>{sizes.map((z) => <th key={z} scope="col">{z} px</th>)}<th scope="col">Preto e branco</th></tr></thead>
          <tbody>
            {states.map((x) => (
              <tr key={x.id}><th scope="row">{x.label}</th>{sizes.map((z) => <td key={z}><StreakIcon state={x.id} size={z} /></td>)}<td className="of-bw"><StreakIcon state={x.id} size={24} /></td></tr>
            ))}
            <tr><th scope="row">Proteção disponível / usada</th>{sizes.map((z) => <td key={z}><FreezeIcon size={z} /> <FreezeIcon size={z} used /></td>)}<td className="of-bw"><FreezeIcon size={24} /> <FreezeIcon size={24} used /></td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

