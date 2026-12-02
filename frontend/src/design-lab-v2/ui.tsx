import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ZOLACK_GIFS, ZOLACK_SIZES, zolackSrc, type ZolackMove, type ZolackSize } from '../lib/zolack';
import { Z_DEFAULT, Z_SPOTS, zOption, type ZConfig, type ZSpot as ZSpotId } from './zolack/spots';
import { Icon, type IconName } from '../design-lab/icons';
import { CODE_LINES, DEBUG, FIXED_LINES, LAB, LESSON, pt, XP_LESSON, type Demo, type State } from './engine';
import { Burst, PressButton, RollingNumber, Typewriter, useAnim, useStyle } from './motion';
import { Celebration, CorrectDecor, CrawlingBug, ProgressBar, StreakFlourish, StreakNumber, XpNumber } from './effects';
import { FreezeIcon, StreakIcon, type StreakState } from './StreakIcon';
import { history, plural, RULES, type Streak } from './streak';

/* ---------- Zolack: os cinco GIFs originais ---------- */

export type GifMove = ZolackMove;
const ALT: Record<GifMove, string> = {
  wave: 'Zolack acenando e fazendo sinal positivo',
  think: 'Zolack pensando, cercado de símbolos de código',
  celebrate: 'Zolack pulando com confete',
  idle: 'Zolack parado, respirando',
  heart: 'Zolack fazendo um coração com as mãos',
};
const base = () => import.meta.env.BASE_URL;

/** Configuração do Zolack na prévia: GIF de cada momento e o controle "Ver no tamanho original". */
export const ZolackLabContext = createContext<{ cfg: ZConfig; original: boolean }>({ cfg: Z_DEFAULT, original: false });

/**
 * GIF original com largura responsiva: tamanho de celular na moldura estreita e de desktop a partir de 760 px de
 * moldura (container query). Altura pela proporção do arquivo, espaço reservado antes de carregar, quadro parado do
 * próprio GIF no movimento reduzido. `px` fixa uma largura; `original` mostra os cerca de 315 px do arquivo.
 */
export function ZGif({ move, size = 'md', px, still = false, decorative = false, reserve = false, original, className = '' }: {
  move: GifMove; size?: ZolackSize; px?: number; still?: boolean; decorative?: boolean; reserve?: boolean; original?: boolean; className?: string;
}) {
  const anim = useAnim();
  const ctx = useContext(ZolackLabContext);
  const g = ZOLACK_GIFS[move];
  const orig = original ?? ctx.original;
  const [m, d] = px ? [px, px] : ZOLACK_SIZES[size];
  const style = { '--zw': `${orig ? g.w : m}px`, '--zwd': `${orig ? g.w : d}px`, '--zar': `${g.w} / ${g.h}` } as CSSProperties;
  return (
    <span className={`zgif zgif-${size}${orig ? ' is-original' : ''} ${className}`} style={style} data-move={move}>
      {!reserve && <img src={zolackSrc(move, still || anim.reduced, base())} alt={decorative ? '' : ALT[move]} width={g.w} height={g.h} decoding="async" />}
    </span>
  );
}

/** O GIF escolhido para um momento (aba Zolack), no tamanho daquele momento. */
export function ZSpot({ spot, reserve = false, className = '' }: { spot: ZSpotId; reserve?: boolean; className?: string }) {
  const { cfg } = useContext(ZolackLabContext);
  const o = zOption(cfg, spot);
  if (o.kind === 'none' || !o.gif) return null;
  const size = Z_SPOTS.find((x) => x.id === spot)!.size;
  return <ZGif move={o.gif} size={size} decorative reserve={reserve} className={className} />;
}

/* ---------- Ofensiva ---------- */

export function todayState(s: State, st: Streak): StreakState {
  if (s.pendingStreak !== null) return 'pending';
  if (s.celebration === 'milestone') return 'milestone';
  if (st.studiedToday) return 'active';
  if (st.current === 0) return 'off';
  return 'pending';
}

export function todayLabel(s: State, st: Streak) {
  if (st.studiedToday && s.pendingStreak === null) return 'Hoje garantido';
  if (st.current === 0) return 'Comece uma sequência hoje';
  return 'Hoje pendente';
}

/** Botão compacto da ofensiva (barra superior). Tocar abre o histórico. */
export function StreakChip({ demo, className = '', size = 22 }: { demo: Demo; className?: string; size?: number }) {
  const { state: s, streak: st, actions } = demo;
  const ts = todayState(s, st);
  return (
    <button type="button" className={`streak-chip ${className}`} data-state={ts} onClick={() => actions.panel(true)}
      aria-label={`Ofensiva: ${plural(s.shownStreak, 'dia', 'dias')}. ${todayLabel(s, st)}. Abrir histórico`}>
      <StreakIcon state={ts} size={size} />
      <RollingNumber value={s.shownStreak} className="streak-num" />
    </button>
  );
}

/** Bloco da tela Aprender: contador, ícone, estado de hoje e Continuar aula juntos. */
export function StreakResume({ demo, variant, children }: { demo: Demo; variant: string; children?: ReactNode }) {
  const { state: s, streak: st, actions } = demo;
  const ts = todayState(s, st);
  const done = st.studiedToday && s.pendingStreak === null;
  const hid = useId();
  return (
    <section className={`sr sr-${variant}`} data-state={ts} aria-labelledby={hid}>
      <button type="button" className="sr-streak" onClick={() => actions.panel(true)} aria-label={`${plural(s.shownStreak, 'dia seguido', 'dias seguidos')}. ${todayLabel(s, st)}. Ver histórico, recorde e proteções`}>
        <StreakIcon state={ts} size={variant === 'oficina' ? 64 : 44} />
        <span className="sr-count"><RollingNumber value={s.shownStreak} /><small>{s.shownStreak === 1 ? 'dia' : 'dias'}</small></span>
      </button>
      <div className="sr-body">
        <p className="sr-today" data-done={done ? '' : undefined}>
          {done ? <Icon name="check" size={16} /> : <span className="sr-dot" aria-hidden="true" />}
          {done ? 'Hoje garantido' : 'Hoje pendente'}
          <span className="sr-sub">{done ? (s.lessonsToday > 1 ? ` · ${s.lessonsToday} aulas hoje` : ' · ofensiva mantida') : ' · uma aula mantém a sequência'}</span>
        </p>
        {s.notice && <p className="sr-notice"><ZSpot spot="freeze" className="z-aside" /><FreezeIcon size={16} /> {s.notice}</p>}
        <h2 id={hid} className="sr-title">{pt(LESSON.title)}</h2>
        <p className="sr-where">HTML · Estrutura · exercício {s.solved ? '5 concluído' : '5 de 5'}</p>
        <PressButton tone={done ? 'quiet' : 'primary'} onClick={actions.open} wide>{done ? 'Abrir a aula' : 'Continuar aula'} <Icon name="arrow" size={18} /></PressButton>
        {children}
      </div>
    </section>
  );
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DAY_LABEL: Record<string, string> = {
  studied: 'estudado', protected: 'coberto por proteção', missed: 'sem estudo', 'today-pending': 'hoje, pendente', 'today-done': 'hoje, garantido', future: '', before: 'antes da sequência',
};

/** Painel da ofensiva: histórico, recorde e proteções. Fica dentro da moldura do aparelho. */
export function StreakPanel({ demo }: { demo: Demo }) {
  const { state: s, streak: st, actions } = demo;
  const ref = useRef<HTMLDivElement>(null);
  const hid = useId();
  const days = history(new Set(s.studied), st, 5);
  const studiedCount = s.studied.length;
  useEffect(() => {
    if (!s.panel) return;
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => opener?.focus?.();
  }, [s.panel]);
  if (!s.panel) return null;
  const ts = todayState(s, st);
  return (
    <div className="sp-backdrop" onClick={(e) => { if (e.target === e.currentTarget) actions.panel(false); }}>
      <div className="sp" role="dialog" aria-modal="true" aria-labelledby={hid} tabIndex={-1} ref={ref}
        onKeyDown={(e) => { if (e.key === 'Escape') actions.panel(false); }}>
        <header className="sp-head">
          <StreakIcon state={ts} size={56} />
          <div>
            <h2 id={hid}>{plural(s.shownStreak, 'dia seguido', 'dias seguidos')}</h2>
            <p>{todayLabel(s, st)}</p>
          </div>
          <button type="button" className="sp-close" onClick={() => actions.panel(false)} aria-label="Fechar"><Icon name="cross" size={20} /></button>
        </header>
        <dl className="sp-stats">
          <div><dt>Recorde</dt><dd>{plural(Math.max(st.best, s.shownStreak), 'dia', 'dias')}</dd></div>
          <div><dt>Proteções</dt><dd className="sp-freezes">{Array.from({ length: RULES.maxFreezes }, (_, i) => <FreezeIcon key={i} size={20} used={i >= st.freezes} />)} <span>{st.freezes} de {RULES.maxFreezes}</span></dd></div>
          <div><dt>Dias estudados</dt><dd>{studiedCount}</dd></div>
        </dl>
        <h3 className="sp-h3">Últimas 5 semanas</h3>
        <div className="sp-cal" role="list" aria-label="Histórico das últimas cinco semanas">
          {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => <span key={i} className="sp-dow" aria-hidden="true">{d}</span>)}
          {days.map((d) => {
            const day = Number(d.iso.slice(8));
            const label = d.state === 'future' ? '' : `${day} de ${MONTHS[Number(d.iso.slice(5, 7)) - 1]}: ${DAY_LABEL[d.state]}`;
            return (
              <span key={d.iso} role={d.state === 'future' ? 'presentation' : 'listitem'} className={`sp-day d-${d.state}`} aria-label={label || undefined} title={label || undefined}>
                {d.state === 'studied' || d.state === 'today-done' ? <StreakIcon state="active" size={18} />
                  : d.state === 'protected' ? <FreezeIcon size={18} />
                  : d.state === 'today-pending' ? <StreakIcon state="pending" size={18} />
                  : <span className="sp-num" aria-hidden="true">{d.state === 'future' ? '' : day}</span>}
              </span>
            );
          })}
        </div>
        <p className="sp-legend"><StreakIcon state="active" size={14} /> estudado <FreezeIcon size={14} /> proteção usada <StreakIcon state="pending" size={14} /> hoje pendente</p>
        <p className="sp-rule">Se um dia passar sem estudo, uma proteção cobre esse dia automaticamente e a sequência continua. Você ganha uma proteção a cada {RULES.refillAfterDays} dias estudados, até {RULES.maxFreezes}.</p>
      </div>
    </div>
  );
}

/* ---------- Exercício de depuração (mesma aula nas três propostas) ---------- */

export function CodeLines({ demo, className = '', numbers = true }: { demo: Demo; className?: string; numbers?: boolean }) {
  const { state: s, actions } = demo;
  const name = useId();
  const locked = s.solved;
  const gaze = s.gaze === 'line';
  if (s.codeFixed) {
    // Documento corrigido: o title subiu para dentro do head (linha 5).
    return (
      <fieldset className={`cl cl-fixed ${className}`} disabled>
        <legend className="cl-legend">Documento corrigido <span className="cl-ok"><Icon name="check" size={14} /> validador sem erros</span></legend>
        <div className="cl-lines">
          {FIXED_LINES.map((code, i) => (
            <div key={i} className={`cl-line${i === 4 ? ' is-moved' : ''}`} data-n={i + 1} data-verdict={i === 4 ? 'ok' : undefined}>
              {numbers && <span className="cl-n" aria-hidden="true">{i + 1}</span>}
              <code className="cl-code">{code || ' '}</code>
              {i === 4 && <span className="cl-mark"><Icon name="check" size={16} /><span className="sr-only">linha movida para o head</span></span>}
            </div>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className={`cl ${className}${gaze ? ' gaze' : ''}`} data-fix="line" disabled={locked} key={gaze ? `g${s.fx.n}` : 'n'}>
      <legend className="cl-legend">1. Toque na linha com problema {gaze && <FixTag />}</legend>
      {gaze && <CrawlingBug />}
      <div className="cl-lines">
        {CODE_LINES.map((code, i) => {
          const n = i + 1;
          const picked = s.line === n;
          const verdict = s.check && picked ? (s.check.lineOk ? 'ok' : 'bad') : s.solved && picked ? 'ok' : undefined;
          return (
            <label key={n} className="cl-line" data-n={n} data-picked={picked ? '' : undefined} data-verdict={verdict}>
              <input type="radio" name={name} value={n} checked={picked} onChange={() => actions.pickLine(n)} />
              {numbers && <span className="cl-n" aria-hidden="true">{n}</span>}
              <code className="cl-code"><span className="sr-only">Linha {n}: </span>{code || ' '}</code>
              {verdict === 'ok' && <span className="cl-mark"><Icon name="check" size={16} /><span className="sr-only">linha certa</span></span>}
              {verdict === 'bad' && <span className="cl-mark"><Icon name="cross" size={16} /><span className="sr-only">não é esta</span></span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function FixTag() {
  return <span className="fix-tag"><Icon name="arrow" size={14} /> Corrija aqui</span>;
}

/** Texto com `código` inline. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return <>{parts.map((p, i) => (p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>))}</>;
}

export function FixOptions({ demo, className = '' }: { demo: Demo; className?: string }) {
  const { state: s, actions } = demo;
  const name = useId();
  const gaze = s.gaze === 'option';
  return (
    <fieldset className={`fo ${className}${gaze ? ' gaze' : ''}`} data-fix="option" disabled={s.solved} key={gaze ? `g${s.fx.n}` : 'n'}>
      <legend className="fo-legend">2. Escolha a correção {gaze && <FixTag />}</legend>
      {gaze && <CrawlingBug />}
      {DEBUG.options.map((o: any) => {
        const picked = s.option === o.id;
        const verdict = s.check && picked ? (s.check.optionOk ? 'ok' : 'bad') : s.solved && picked ? 'ok' : undefined;
        return (
          <label key={o.id} className="fo-opt" data-picked={picked ? '' : undefined} data-verdict={verdict}>
            <input type="radio" name={name} checked={picked} onChange={() => actions.pickOption(o.id)} />
            <span className="fo-key" aria-hidden="true">{o.id.toUpperCase()}</span>
            <span className="fo-text"><Inline text={pt(o.text)} /></span>
            {verdict === 'bad' && <Icon name="cross" size={16} />}
            {verdict === 'ok' && <Icon name="check" size={16} />}
          </label>
        );
      })}
    </fieldset>
  );
}

/** Depois de "Tentar de novo", o foco vai direto para a parte que precisa de correção. */
export function useRetryFocus(root: React.RefObject<HTMLElement | null>, s: State) {
  const last = useRef<State['check']>(null);
  useEffect(() => {
    if (last.current && !last.current.ok && !s.check) {
      const fix = last.current.fix;
      const target = root.current?.querySelector<HTMLInputElement>(`[data-fix="${fix}"] input:checked, [data-fix="${fix}"] input`);
      target?.focus({ preventScroll: false });
    }
    last.current = s.check;
  }, [s.check]); // eslint-disable-line react-hooks/exhaustive-deps
  // No erro, rola até a parte corrigível sem roubar o foco do botão.
  useEffect(() => {
    if (!s.gaze) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-fix="${s.gaze}"]`);
    if (el) scrollIntoContainer(el);
  }, [s.gaze, s.fx.n]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function scrollIntoContainer(el: HTMLElement, pad = 16) {
  let p = el.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (!p) return;
  const top = el.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - pad;
  p.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** Barra de ação inferior: Verificar e Dica antes; faixa de resultado depois (verde ou vermelha). */
export function ActionBar({ demo, className = '', hintLabel = 'Dica', children }: { demo: Demo; className?: string; hintLabel?: string; children?: ReactNode }) {
  const { state: s, actions } = demo;
  const c = s.check;
  const ready = !!s.line && !!s.option;
  if (c) {
    return (
      <div className={`fb ${className} fb-${c.ok ? 'ok' : 'bad'}`} key={`fb${s.fx.n}`} role="status" aria-live="polite">
        {c.ok && <CorrectDecor />}
        <div className="fb-row">
          <span className="fb-badge"><Icon name={c.ok ? 'check' : 'cross'} size={26} /></span>
          <div className="fb-text">
            {/* O Zolack fica ao lado da explicação; o botão continua logo abaixo. */}
            <ZSpot spot={c.ok ? 'correct' : 'error'} className="z-aside" />
            <p className="fb-title">{c.title}</p>
            <p className="fb-body"><Inline text={c.body} /></p>
          </div>
        </div>
        <div className="fb-actions">
          {c.ok
            ? <PressButton tone="ok" wide onClick={actions.next}>Continuar</PressButton>
            : <>
                {!s.hintShown && <button type="button" className="fb-link" onClick={actions.hint}><Icon name="hint" size={18} /> {hintLabel}</button>}
                <PressButton tone="bad" wide onClick={actions.retry}>Tentar de novo</PressButton>
              </>}
        </div>
        {children}
      </div>
    );
  }
  return (
    <div className={`ab ${className}`}>
      {!s.hintShown && <button type="button" className="ab-hint" onClick={actions.hint}><Icon name="hint" size={18} /> {hintLabel}</button>}
      <PressButton tone="primary" wide disabled={!ready} onClick={actions.verify} aria-describedby={ready ? undefined : undefined}>Verificar</PressButton>
      {!ready && <span className="ab-need">{!s.line && !s.option ? 'Escolha a linha e a correção' : !s.line ? 'Falta escolher a linha' : 'Falta escolher a correção'}</span>}
    </div>
  );
}

export const HINT = () => pt(DEBUG.hint);

/* ---------- Conclusão da aula ---------- */

/**
 * Sequência da conclusão: selo, XP e, no passo certo, a ofensiva. O contador só muda quando a ofensiva entra em cena
 * (ou na hora, no movimento reduzido). O marco grande aparece uma vez e é fechado pelo estudante.
 */
export function LessonComplete({ demo, variant }: { demo: Demo; variant: string; zolack?: (kind: 'milestone' | 'lesson') => ReactNode }) {
  const { state: s, streak: st, actions } = demo;
  const anim = useAnim();
  const reduced = anim.reduced;
  const [step, setStep] = useState(reduced ? 3 : 0);
  useEffect(() => {
    if (reduced) { setStep(3); actions.commitStreak(); return; }
    setStep(0);
    const k = (anim.level === 'exagerado' ? 1.25 : anim.level === 'suave' ? 0.8 : 1) / anim.speed;
    const t = [setTimeout(() => setStep(1), 250 * k), setTimeout(() => setStep(2), 700 * k), setTimeout(() => { setStep(3); actions.commitStreak(); }, 1300 * k)];
    return () => t.forEach(clearTimeout);
  }, [s.fx.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const kind = s.celebration;
  const ts = step >= 3 ? (kind === 'milestone' ? 'milestone' : todayState(s, st)) : 'pending';
  const msg = kind === 'kept' ? `Hoje já estava garantido. Continua em ${plural(s.shownStreak, 'dia', 'dias')}.`
    : kind === 'milestone' ? `${s.shownStreak} dias seguidos. Novo marco!`
    : step >= 3 ? `Dia garantido. ${plural(s.shownStreak, 'dia seguido', 'dias seguidos')}.` : 'Ofensiva de hoje';
  const lessons = LAB.module.lessons.length;
  return (
    <div className={`lc lc-${variant}`} data-step={step} key={`lc${s.fx.n}`}>
      <Celebration run={step >= 1} />
      <div className="lc-seal">
        <span className="lc-ring"><Icon name="check" size={44} /></span>
      </div>
      <p className="lc-kicker">Aula concluída</p>
      <h2 className="lc-title">{pt(LESSON.title)}</h2>
      <div className="lc-row">
        <div className="lc-stat lc-xp" data-on={step >= 2 ? '' : undefined}>
          <Icon name="star" size={22} />
          <span><strong><XpNumber value={XP_LESSON} run={step >= 2} /></strong><small>{s.xpToday} XP hoje</small></span>
        </div>
        <div className={`lc-stat lc-streak${kind === 'kept' ? ' is-kept' : ''}`} data-on={step >= 3 ? '' : undefined} aria-live="polite">
          <StreakFlourish on={step >= 3 && kind !== 'kept'} />
          <StreakIcon state={ts} size={kind === 'kept' ? 30 : 38} />
          <span><strong><StreakNumber value={s.shownStreak} /> {s.shownStreak === 1 ? 'dia' : 'dias'}</strong><small>{msg}</small></span>
        </div>
      </div>
      <div className="lc-progress">
        <p className="lc-progress-k">Estrutura: 1 de {lessons} aulas</p>
        {step >= 2 ? <ProgressBar value={1} total={lessons} label={`Módulo Estrutura: 1 de ${lessons} aulas concluídas`} /> : <div className="pg pg-bar" />}
      </div>
      {/* Espaço do GIF reservado desde o início: quando ele entra, nada pula. */}
      {kind !== 'milestone' && <div className="lc-z"><ZSpot spot="complete" reserve={step < 1} /></div>}
      <div className="lc-actions">
        <PressButton tone="primary" wide onClick={actions.home}>Continuar</PressButton>
      </div>
      {kind === 'milestone' && step >= 3 && (
        <div className="ms" role="dialog" aria-modal="false" aria-label={`Marco de ${s.shownStreak} dias`}>
          <div className="ms-card">
            {!reduced && <Burst count={anim.level === 'exagerado' ? 34 : 18} spread={anim.level === 'exagerado' ? 1.6 : 1} />}
            <div className="ms-stage"><ZSpot spot="milestone" /></div>
            <p className="ms-num"><StreakIcon state="milestone" size={40} /> {s.shownStreak}</p>
            <p className="ms-title">dias seguidos</p>
            <p className="ms-text">Marco alcançado. Esta comemoração aparece uma vez por marco; o próximo é em {nextMilestone(s.shownStreak)} dias.</p>
            <PressButton tone="gold" wide onClick={actions.dismissCelebration}>Seguir estudando</PressButton>
          </div>
        </div>
      )}
    </div>
  );
}

function nextMilestone(n: number) {
  return [7, 14, 30, 50, 100, 365].find((m) => m > n) ?? n + 100;
}

/* ---------- Navegação ---------- */

export const NAV: { id: string; label: string; icon: IconName }[] = [
  { id: 'learn', label: 'Aprender', icon: 'learn' },
  { id: 'practice', label: 'Praticar', icon: 'practice' },
  { id: 'lab', label: 'Laboratório', icon: 'lab' },
  { id: 'profile', label: 'Perfil', icon: 'profile' },
];

export function NavLinks({ onHome, className = '' }: { onHome: () => void; className?: string }) {
  return (
    <nav aria-label="Navegação principal" className={className}>
      {NAV.map((n) => (
        <a key={n.id} href="#" aria-current={n.id === 'learn' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); if (n.id === 'learn') onHome(); }}>
          <Icon name={n.icon} size={20} /><span>{n.label}</span>
        </a>
      ))}
    </nav>
  );
}

export function Bell({ count = 1 }: { count?: number }) {
  return <button type="button" className="bell" aria-label={`Avisos: ${count} novo`}><Icon name="bell" size={20} />{count > 0 && <span className="bell-n" aria-hidden="true">{count}</span>}</button>;
}

function HintText() {
  const st = useStyle('hint');
  if (st === 'digitacao') return <Typewriter text={HINT().replace(/`/g, '')} cps={55} />;
  return <Inline text={HINT()} />;
}

export function HintBox({ demo, className = '', withZolack = true }: { demo: Demo; className?: string; withZolack?: boolean }) {
  if (!demo.state.hintShown || demo.state.solved) return null;
  return (
    <aside className={`hint ${className}`} aria-label="Dica">
      {withZolack && <ZSpot spot="hint" className="z-aside" />}
      <div><p className="hint-k"><Icon name="hint" size={16} /> Dica</p><p><HintText /></p></div>
    </aside>
  );
}
