// CodeCK · orquestração da página: intro, rolagem, interações e a ponte com a arena 3D.
import { criarArena } from './cena.js';

const { gsap, ScrollTrigger, SplitText, ScrambleTextPlugin, Draggable, DrawSVGPlugin } = window;
gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin, Draggable, DrawSVGPlugin);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const raiz = document.documentElement;
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const celular = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
const mouseFino = matchMedia('(hover: hover) and (pointer: fine)').matches;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
window.__codeckOk = true;

/* ---------------- Rolagem: sempre nativa (o 3D nunca segura a página) ---------------- */
ScrollTrigger.config({ ignoreMobileResize: true });
function irPara(alvo) {
  const el = typeof alvo === 'string' ? $(alvo) : alvo;
  if (!el) return;
  el.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth' });
}
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href');
  if (id.length < 2) return;
  const alvo = $(id); if (!alvo) return;
  e.preventDefault();
  fecharMenu();
  irPara(alvo);
  if (id === '#conteudo') alvo.focus({ preventScroll: true });
}));

/* ---------------- Arena 3D ---------------- */
let arena = null;
let progressoModelo = 0;
try {
  arena = criarArena({ canvas: $('#arena'), movimentoReduzido: reduzido, celular, aoProgresso: (p) => { progressoModelo = p; } });
  raiz.classList.remove('sem-gl');
} catch { arena = null; }
const modeloPronto = arena ? arena.pronto.then(() => { progressoModelo = 1; raiz.classList.add('gl-pronto'); return true; }).catch(() => { raiz.classList.add('sem-gl'); return false; }) : Promise.resolve(false);

/* ---------------- Intro: terminal compila o herói (curta e nunca prende a rolagem) ---------------- */
const intro = $('#intro');
let pularIntro = () => {};
async function rodarIntro() {
  if (reduzido || !raiz.classList.contains('com-intro')) { intro.classList.add('saiu'); return; }
  const digitado = $('#intro-digitado'), log = $('#intro-log'), barra = $('#intro-barra'), pct = $('#intro-pct');
  let pulou = false;
  const fim = new Promise((r) => { pularIntro = () => { pulou = true; r(); }; });
  // qualquer gesto da pessoa encerra a abertura na hora
  const eventos = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'];
  const cancelar = () => pularIntro();
  eventos.forEach((t) => addEventListener(t, cancelar, { passive: true }));
  $('#intro-pular').addEventListener('click', cancelar);
  const o = { v: 0 };
  const tw = gsap.to(o, { v: 1, duration: 0.95, ease: 'power1.inOut', onUpdate: () => { barra.style.transform = `scaleX(${o.v})`; pct.textContent = String(Math.round(o.v * 100)).padStart(3, '0') + '%'; } });
  const roteiro = (async () => {
    const cmd = 'codeck run zolack';
    for (let i = 0; i < cmd.length; i += 2) { if (pulou) return; digitado.textContent = cmd.slice(0, i + 2); await espera(22); }
    const linhas = [
      '<span class="dim">[1/3]</span> zolack.glb <span class="roxo">(meshopt)</span> <span class="ok">ok</span>',
      '<span class="dim">[2/3]</span> java c cpp csharp python js ts sql <span class="ok">8/8</span>',
      '<span class="dim">[3/3]</span> executor isolado: rede desligada <span class="ok">ok</span>',
      '<span class="ouro">BUILD SUCCESSFUL</span> <span class="dim">herói compilado</span>',
    ];
    for (const html of linhas) { if (pulou) return; log.insertAdjacentHTML('beforeend', html + '\n'); await espera(120); }
  })();
  await Promise.race([Promise.all([roteiro, espera(900)]), fim, espera(1200)]);
  eventos.forEach((t) => removeEventListener(t, cancelar));
  tw.kill();
  const term = $('.intro-term', intro);
  if (pulou) { intro.classList.add('saiu'); return; }
  barra.style.transform = 'scaleX(1)'; pct.textContent = '100%';
  await new Promise((r) => gsap.timeline({ onComplete: r })
    .to(term, { scaleY: 0.012, duration: 0.14, ease: 'power3.in' })
    .to(intro, { opacity: 0, duration: 0.18 }));
  intro.classList.add('saiu');
}

/* ---------------- Entrada do herói ---------------- */
function entradaHeroi() {
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
  if (reduzido) return;
  const linhas = $$('.hero-titulo .ht-l1, .hero-titulo .ht-l2');
  // As linhas são <span>: o nome acessível fica no <h1> e as letras divididas saem da árvore de acessibilidade.
  const titulo = $('#hero-titulo');
  titulo.setAttribute('aria-label', titulo.textContent.replace(/\s+/g, ' ').trim());
  const split = SplitText.create(linhas, { type: 'words,chars', wordsClass: 'pal', charsClass: 'ch', aria: 'hidden' });
  tl.from(split.chars, { yPercent: 120, rotateX: -90, opacity: 0, transformOrigin: '50% 100% -20px', duration: 1.1, stagger: 0.035 })
    .from('.hud-linha', { opacity: 0, x: -20, duration: 0.6 }, 0.05)
    .to('[data-scramble]', { duration: 1.1, scrambleText: { text: 'ZOLACK ONLINE', chars: '01<>/{}#$', speed: 0.5 } }, 0.1)
    .from('.hero-sub', { opacity: 0, y: 24, duration: 0.9 }, 0.45)
    .from('.hero-ctas .btn', { opacity: 0, y: 26, stagger: 0.08, duration: 0.8 }, 0.55)
    .from('.hero-hud li', { opacity: 0, y: 16, stagger: 0.08, duration: 0.7 }, 0.7)
    .from('.hud-cantos i', { opacity: 0, scale: 1.6, stagger: 0.05, duration: 0.6 }, 0.2)
    .from('.rolar', { opacity: 0, duration: 0.8 }, 1.1);
  $$('.hero-hud b').forEach((b) => {
    const fim = Number(b.textContent); const o = { v: 0 };
    tl.to(o, { v: fim, duration: 1.2, ease: 'power2.out', onUpdate: () => { b.textContent = Math.round(o.v); } }, 0.8);
  });
}

(async () => {
  const fontes = document.fonts?.ready ?? Promise.resolve();
  const introFeita = rodarIntro();
  await fontes;
  if (!reduzido) montarRolagem();
  else montarEstatico();
  await introFeita;
  arena?.iniciar();
  entradaHeroi();
  modeloPronto.then((ok) => { if (ok) arena.revelar(); });
})();

/* ---------------- Topo e menu ---------------- */
const topo = $('#cabecalho'), menuBt = $('#menu-bt'), nav = $('#topo-nav');
function fecharMenu() { nav.classList.remove('aberto'); menuBt.setAttribute('aria-expanded', 'false'); }
menuBt.addEventListener('click', () => {
  const abrir = !nav.classList.contains('aberto');
  nav.classList.toggle('aberto', abrir); menuBt.setAttribute('aria-expanded', String(abrir));
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharMenu(); });
let ultimoY = 0;
addEventListener('scroll', () => {
  const y = scrollY;
  topo.classList.toggle('rolou', y > 30);
  topo.classList.toggle('escondido', y > 500 && y > ultimoY + 4 && !nav.classList.contains('aberto'));
  if (y < ultimoY - 4) topo.classList.remove('escondido');
  ultimoY = y;
}, { passive: true });
$$('.topo-nav a').forEach((a) => {
  const sec = $(a.getAttribute('href'));
  if (sec) ScrollTrigger.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: (s) => a.classList.toggle('ativo', s.isActive) });
});

/* ---------------- Cursor e botões magnéticos ---------------- */
if (mouseFino && !reduzido) {
  raiz.classList.add('tem-mouse');
  const cur = $('.cursor'), mira = $('.cursor-mira'), anel = $('.cursor-anel');
  const mx = gsap.quickTo(mira, 'x', { duration: 0.08 }), my = gsap.quickTo(mira, 'y', { duration: 0.08 });
  const ax = gsap.quickTo(anel, 'x', { duration: 0.35, ease: 'power3' }), ay = gsap.quickTo(anel, 'y', { duration: 0.35, ease: 'power3' });
  addEventListener('pointermove', (e) => { mx(e.clientX); my(e.clientY); ax(e.clientX); ay(e.clientY); }, { passive: true });
  document.addEventListener('pointerover', (e) => cur.classList.toggle('sobre', !!e.target.closest('a, button, .carta, .lacuna')), { passive: true });
  $$('.magnetico').forEach((b) => {
    const qx = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'elastic.out(1,0.4)' }), qy = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'elastic.out(1,0.4)' });
    let r = null;
    b.addEventListener('pointerenter', () => { r = b.getBoundingClientRect(); }, { passive: true });
    b.addEventListener('pointermove', (e) => { if (r) { qx((e.clientX - r.left - r.width / 2) * 0.3); qy((e.clientY - r.top - r.height / 2) * 0.4); } }, { passive: true });
    b.addEventListener('pointerleave', () => { qx(0); qy(0); });
  });
}

/* ---------------- Cartas com inclinação ---------------- */
if (mouseFino && !reduzido) {
  $$('.carta').forEach((c) => {
    let r = null, raf = 0, ev = null;
    c.addEventListener('pointerenter', () => { r = c.getBoundingClientRect(); }, { passive: true });
    c.addEventListener('pointermove', (e) => { ev = e; if (!raf) raf = requestAnimationFrame(() => { raf = 0; inclinar(ev); }); }, { passive: true });
    function inclinar(e) {
      if (!r) return; const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      c.style.setProperty('--ry', ((px - 0.5) * 16).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((0.5 - py) * 14).toFixed(2) + 'deg');
      c.style.setProperty('--gx', (px * 100).toFixed(1) + '%'); c.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    }
    c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
}

/* ---------------- Nome da animação no hero ---------------- */
const tagAnim = $('[data-anim-nome]');
arena?.aoAnimar((n) => { if (tagAnim) tagAnim.textContent = n + '()'; });

/* ---------------- Marquee ---------------- */
function montarMarquee() {
  const trilhos = $$('.mq-trilho');
  trilhos.forEach((t, i) => {
    t.innerHTML += t.innerHTML; // duas cópias para o laço sem emenda
    t._tw = i === 0
      ? gsap.fromTo(t, { xPercent: 0 }, { xPercent: -50, duration: 32, ease: 'none', repeat: -1 })
      : gsap.fromTo(t, { xPercent: -50 }, { xPercent: 0, duration: 46, ease: 'none', repeat: -1 });
  });
  ScrollTrigger.create({
    trigger: '.marquee', start: 'top bottom', end: 'bottom top',
    onUpdate: (s) => { const v = Math.min(4, 1 + Math.abs(s.getVelocity()) / 600); trilhos.forEach((t) => gsap.to(t._tw, { timeScale: v, duration: 0.3, overwrite: true })); },
    onToggle: (s) => trilhos.forEach((t) => (s.isActive ? t._tw.play() : t._tw.pause())),
  });
}

/* ---------------- Momentos de rolagem ---------------- */
function revelarTitulos() {
  $$('.titulo-split, .ling-texto h2').forEach((h) => {
    const s = SplitText.create(h, { type: 'lines', mask: 'lines', linesClass: 'ln' });
    gsap.from(s.lines, { yPercent: 110, duration: 1.1, ease: 'power4.out', stagger: 0.09, scrollTrigger: { trigger: h, start: 'top 85%' } });
  });
  $$('.rotulo').forEach((r) => gsap.from(r, { opacity: 0, x: -30, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: r, start: 'top 90%' } }));
  $$('.lead').forEach((p) => gsap.from(p, { opacity: 0, y: 30, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: p, start: 'top 88%' } }));
}

function montarLinguagens() {
  const n = $('#ling-n');
  const rotulos = $$('.bloco');
  gsap.set(rotulos, { '--on': 0 });
  gsap.set($$('.bloco b, .bloco small'), { opacity: 0, y: 10 });
  let ultimoN = -1;
  ScrollTrigger.create({
    trigger: '.sec-ling', pin: '.ling-pin', start: 'top top', end: () => '+=' + Math.round(innerHeight * 1.6), scrub: 0.6, anticipatePin: 1,
    onUpdate: (s) => {
      const m = Math.min(1, s.progress / 0.8);
      if (arena) arena.mix = m;
      const k = Math.floor(Math.min(1, m) * 8 + 0.001);
      if (k !== ultimoN) {
        ultimoN = k; n.textContent = k;
        rotulos.forEach((b, i) => gsap.to(b.querySelectorAll('b, small'), { opacity: i < k ? 1 : 0, y: i < k ? 0 : 10, duration: 0.4, overwrite: true }));
        if (k === 8) arena?.glitch(0.5);
      }
    },
  });
  ScrollTrigger.addEventListener('refresh', () => arena?.remedir());
}

function montarAprender() {
  gsap.from('.mapa-linha path', { drawSVG: '0%', ease: 'none', scrollTrigger: { trigger: '.mapa', start: 'top 70%', end: 'bottom 55%', scrub: true } });
  $$('.mapa li').forEach((li) => {
    ScrollTrigger.create({ trigger: li, start: 'top 62%', onEnter: () => li.classList.add('aceso'), onLeaveBack: () => li.classList.remove('aceso') });
    gsap.from(li, { opacity: 0, x: 40, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: li, start: 'top 86%' } });
  });
  gsap.from('.carta', { opacity: 0, y: 90, rotateX: -35, transformOrigin: '50% 100%', stagger: 0.1, duration: 1.1, ease: 'power4.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: '.cartas', start: 'top 85%' } });
}

function montarExecutor() {
  gsap.from('.limites-a li', { opacity: 0, x: -80, stagger: 0.09, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: '.exec-grade', start: 'top 72%' } });
  gsap.from('.limites-b li', { opacity: 0, x: 80, stagger: 0.09, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: '.exec-grade', start: 'top 72%' } });
  gsap.from('.exec-status .st', { opacity: 0, scale: 0.6, stagger: 0.06, duration: 0.5, ease: 'back.out(2)', scrollTrigger: { trigger: '.exec-status', start: 'top 90%' } });
}

function montarProgresso() {
  const xp = $('#xp-num'), of = $('#of-num');
  const dias = $$('.semana li'), conq = $$('.conquistas li');
  const tl = gsap.timeline({ paused: true });
  const o = { xp: 0, of: 0 };
  tl.to(o, { xp: 1240, duration: 2, ease: 'power2.out', onUpdate: () => { xp.textContent = Math.round(o.xp).toLocaleString('pt-BR'); } }, 0)
    .to('#xp-barra', { scaleX: 0.72, duration: 2, ease: 'power2.out' }, 0)
    .to(o, { of: 12, duration: 1.6, ease: 'power1.out', onUpdate: () => { of.textContent = Math.round(o.of); } }, 0.2);
  dias.forEach((d, i) => tl.call(() => { d.classList.add('aceso'); gsap.fromTo(d.querySelector('i'), { scale: 1.8 }, { scale: 1.08, duration: 0.5, ease: 'back.out(3)' }); }, null, 0.3 + i * 0.16));
  tl.call(() => $('.escudos').classList.add('on'), null, 1.5);
  conq.forEach((c, i) => tl.call(() => { c.classList.add('on'); gsap.fromTo(c.querySelector('b'), { scale: 0, rotate: -90 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(2.4)' }); }, null, 1.2 + i * 0.14));
  ScrollTrigger.create({ trigger: '#painel', start: 'top 75%', once: true, onEnter: () => { tl.play(); arena?.glitch(0.2); } });
}

function montarFinal() {
  const h = $('#final-titulo');
  ScrollTrigger.create({ trigger: h, start: 'top 85%', end: 'bottom top', onToggle: (s) => h.classList.toggle('ativo', s.isActive) });
  const split = SplitText.create(h, { type: 'words,chars', wordsClass: 'pal', charsClass: 'ch' });
  gsap.from(split.chars, {
    opacity: 0, yPercent: () => gsap.utils.random(-120, 120), xPercent: () => gsap.utils.random(-60, 60), rotate: () => gsap.utils.random(-40, 40),
    stagger: { each: 0.025, from: 'random' }, duration: 1, ease: 'power4.out',
    scrollTrigger: { trigger: h, start: 'top 80%', onEnter: () => arena?.glitch(0.8) },
  });
  gsap.from('.final-ctas .btn', { opacity: 0, y: 30, stagger: 0.08, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: '.final-ctas', start: 'top 92%' } });
}

function montarRolagem() {
  montarMarquee();
  revelarTitulos();
  montarLinguagens();
  montarAprender();
  montarExecutor();
  montarProgresso();
  montarFinal();
  ScrollTrigger.refresh();
}
function montarEstatico() {
  $$('.mapa li').forEach((li) => li.classList.add('aceso'));
  $$('.semana li').forEach((li) => li.classList.add('aceso'));
  $('.escudos').classList.add('on');
  $$('.conquistas li').forEach((li) => li.classList.add('on'));
  $('#xp-num').textContent = (1240).toLocaleString('pt-BR'); $('#of-num').textContent = '12'; $('#ling-n').textContent = '8';
}

/* ---------------- Praticar: mini exercício ---------------- */
const RODADAS = [
  { lang: 'Python', codigo: '<span class="k">for</span> i <span class="k">in</span> <span class="f">range</span>(<span class="n">3</span>):\n    <span class="f">print</span>(i ▢ <span class="n">2</span>)', pecas: ['*', '+', '**', '//'], certa: '*', meta: 'Saída esperada: <b>0 2 4</b>', ok: 'i * 2 dobra cada valor de range(3): 0, 2 e 4.', dica: 'A saída esperada é 0, 2 e 4: cada número dobra.', alt: { q: 'Em Python, range(3) gera 0, 1 e 2.', r: true } },
  { lang: 'JavaScript', codigo: '<span class="k">const</span> nomes = [<span class="s">"Ana"</span>, <span class="s">"Rui"</span>];\n<span class="f">console</span>.log(nomes.▢);', pecas: ['length', 'size', 'count', 'len'], certa: 'length', meta: 'Saída esperada: <b>2</b>', ok: 'Arrays em JavaScript contam itens com .length.', dica: 'Em JavaScript, a propriedade que conta itens de um array tem 6 letras.', alt: { q: 'Em JavaScript, o primeiro item de um array tem índice 1.', r: false } },
  { lang: 'SQL', codigo: '<span class="k">SELECT</span> nome <span class="k">FROM</span> alunos\n▢ xp &gt; <span class="n">100</span>;', pecas: ['WHERE', 'IF', 'WHEN', 'FILTER'], certa: 'WHERE', meta: 'Objetivo: <b>só quem passou de 100 XP</b>', ok: 'WHERE filtra as linhas antes de devolver o resultado.', dica: 'A cláusula que filtra linhas vem logo depois do FROM.', alt: { q: 'SELECT busca dados de uma tabela.', r: true } },
  { lang: 'Java', codigo: '<span class="f">System</span>.out.▢(<span class="s">"Olá, Zolack!"</span>);', pecas: ['println', 'echo', 'log', 'printLine'], certa: 'println', meta: 'Saída esperada: <b>Olá, Zolack!</b>', ok: 'System.out.println imprime e pula a linha.', dica: 'É print com "ln" no fim, de line.', alt: { q: 'Em Java, o tipo String guarda texto.', r: true } },
];
function montarJogo() {
  const codigo = $('#jogo-codigo'), pecasEl = $('#jogo-pecas'), fb = $('#jogo-feedback'), saida = $('#jogo-saida');
  const nEl = $('#jogo-n'), totalEl = $('#jogo-total'), langEl = $('#jogo-lang'), comboEl = $('#jogo-combo'), xpEl = $('#jogo-xp'), xpBar = $('#jogo-xpbar');
  const btPular = $('#jogo-pular'), btProx = $('#jogo-prox'), jogo = $('#jogo');
  let ordem = [], idx = 0, combo = 1, xp = 0, primeira = 0, errou = false, resolvida = false, modoAlt = false, arrastos = [];
  const MAX_XP = 100;
  totalEl.textContent = RODADAS.length;

  function embaralhar(a) { return a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }
  function nova() {
    ordem = embaralhar(RODADAS.map((_, i) => i)); idx = 0; combo = 1; xp = 0; primeira = 0;
    atualizarHud(); render();
  }
  function atualizarHud() {
    nEl.textContent = Math.min(idx + 1, RODADAS.length);
    comboEl.textContent = 'x' + combo;
    xpEl.textContent = xp;
    gsap.to(xpBar, { scaleX: Math.min(1, xp / MAX_XP), duration: 0.8, ease: 'power3.out' });
  }
  function limparArrastos() { arrastos.forEach((d) => d.kill()); arrastos = []; }
  function render() {
    limparArrastos();
    const r = RODADAS[ordem[idx]];
    errou = false; resolvida = false;
    langEl.textContent = modoAlt ? 'Atividade equivalente' : r.lang;
    fb.textContent = ''; fb.className = 'jogo-feedback';
    btProx.hidden = true;
    btPular.textContent = modoAlt ? 'Programar agora' : 'Não posso programar agora';
    pecasEl.innerHTML = '';
    if (modoAlt) {
      codigo.innerHTML = `<span class="c">// Verdadeiro ou falso?</span>\n${r.alt.q}`;
      saida.innerHTML = 'Exercícios de programar pausados. Faça esta atividade equivalente.';
      [['Verdadeiro', true], ['Falso', false]].forEach(([txt, v]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'peca vf'; b.textContent = txt;
        b.addEventListener('click', () => responder(v === r.alt.r, b, txt));
        pecasEl.append(b);
      });
    } else {
      codigo.innerHTML = r.codigo.replace('▢', '<button type="button" class="lacuna" id="lacuna" aria-label="Lacuna: escolha uma peça abaixo">____</button>');
      saida.innerHTML = r.meta;
      $('#lacuna').addEventListener('click', () => { const p = pecasEl.querySelector('.peca:not(.usada)'); p?.focus(); });
      embaralhar(r.pecas).forEach((txt) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'peca'; b.textContent = txt; b.setAttribute('aria-label', `Colocar ${txt} na lacuna`);
        b.addEventListener('click', (e) => { if (e.detail === 0 || !window.Draggable) escolher(b, txt); });
        pecasEl.append(b);
        const d = Draggable.create(b, {
          type: 'x,y', zIndexBoost: true, minimumMovement: 6,
          onClick: () => escolher(b, txt),
          onDrag() { $('#lacuna')?.classList.toggle('alvo', this.hitTest($('#lacuna'), '30%')); },
          onDragEnd() {
            const lac = $('#lacuna'); const acertou = lac && this.hitTest(lac, '30%');
            lac?.classList.remove('alvo');
            gsap.to(b, { x: 0, y: 0, duration: 0.45, ease: 'back.out(2)' });
            if (acertou) escolher(b, txt);
          },
        })[0];
        arrastos.push(d);
      });
    }
    gsap.from([codigo, saida, ...pecasEl.children], { opacity: 0, y: 14, stagger: 0.05, duration: 0.5, ease: 'power3.out' });
  }
  function escolher(b, txt) {
    if (resolvida || b.classList.contains('usada')) return;
    const r = RODADAS[ordem[idx]];
    const lac = $('#lacuna');
    lac.textContent = txt;
    responder(txt === r.certa, b, txt);
  }
  function responder(certo, b, txt) {
    if (resolvida) return;
    const r = RODADAS[ordem[idx]];
    const lac = $('#lacuna');
    if (certo) {
      resolvida = true;
      if (!errou) primeira++;
      const ganho = 10 * combo;
      xp += ganho;
      fb.className = 'jogo-feedback bom';
      fb.textContent = `Correto! ${modoAlt ? '' : r.ok} +${ganho} XP`;
      lac?.classList.add('certa');
      if (!modoAlt) saida.innerHTML = r.meta.replace(/^[^:]+:/, 'Saída: ');
      voarXp(b, ganho);
      combo = errou ? 1 : combo + 1;
      atualizarHud();
      gsap.fromTo(comboEl, { scale: 1.9, rotate: -12 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(3)' });
      $$('.peca', pecasEl).forEach((p) => { if (p !== b) p.classList.add('usada'); });
      arena?.reagir('marco');
      btProx.hidden = false;
      btProx.querySelector('span').textContent = idx + 1 < RODADAS.length ? 'Próximo' : 'Ver resultado';
    } else {
      errou = true; combo = 1; atualizarHud();
      fb.className = 'jogo-feedback ruim';
      fb.textContent = `Ainda não. ${modoAlt ? 'Leia de novo com calma.' : r.dica}`;
      b.classList.add('usada');
      if (lac) { lac.classList.add('errada'); gsap.fromTo(lac, { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1,0.3)', onComplete: () => { lac.classList.remove('errada'); lac.textContent = '____'; } }); }
      gsap.fromTo(jogo, { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1,0.3)' });
      arena?.reagir('bug');
    }
  }
  function voarXp(origem, n) {
    if (reduzido) return;
    const t = document.createElement('span'); t.className = 'xp-voa'; t.textContent = '+' + n + ' XP';
    const rj = jogo.getBoundingClientRect(), ro = origem.getBoundingClientRect(), rb = $('.jogo-xp').getBoundingClientRect();
    jogo.append(t);
    gsap.fromTo(t, { x: ro.left - rj.left, y: ro.top - rj.top, opacity: 1, scale: 0.6 },
      { x: rb.right - rj.left - 90, y: rb.top - rj.top - 6, scale: 1.2, duration: 0.9, ease: 'power3.inOut', onComplete: () => t.remove() });
  }
  btProx.addEventListener('click', () => {
    if (idx >= RODADAS.length) { modoAlt = false; nova(); return; }
    idx++;
    if (idx >= RODADAS.length) { fim(); return; }
    atualizarHud(); render();
  });
  btPular.addEventListener('click', () => { if (idx >= RODADAS.length) return; modoAlt = !modoAlt; render(); });
  function fim() {
    limparArrastos();
    nEl.textContent = RODADAS.length;
    codigo.innerHTML = `<span class="c">// sessão concluída</span>\n<span class="f">acertos_de_primeira</span> = <span class="n">${primeira}</span> <span class="c">// de ${RODADAS.length}</span>\n<span class="f">xp</span> = <span class="n">${xp}</span>`;
    saida.innerHTML = 'Os exercícios não se repetem: a próxima sessão embaralha tudo de novo.';
    pecasEl.innerHTML = '';
    fb.className = 'jogo-feedback bom'; fb.textContent = `Sessão concluída: ${primeira} de ${RODADAS.length} de primeira, ${xp} XP.`;
    btProx.hidden = false; btProx.querySelector('span').textContent = 'Jogar de novo';
    arena?.reagir('deploy');
  }
  nova();
}
montarJogo();

/* ---------------- Laboratório: editor encenado ---------------- */
const EXEMPLOS = [
  { nome: 'Java', onde: 'Roda no executor isolado (javac + java)', cod: 'public class Main {\n  public static void main(String[] args) {\n    int xp = 0;\n    for (int dia = 1; dia <= 3; dia++) {\n      xp += 10 * dia;\n      System.out.println("Dia " + dia + ": " + xp + " XP");\n    }\n  }\n}', saida: 'Dia 1: 10 XP\nDia 2: 30 XP\nDia 3: 60 XP' },
  { nome: 'C', onde: 'Roda no executor isolado (gcc, C17)', cod: '#include <stdio.h>\n\nint main(void) {\n  int combo = 1;\n  for (int i = 0; i < 3; i++) {\n    combo *= 2;\n    printf("combo x%d\\n", combo);\n  }\n  return 0;\n}', saida: 'combo x2\ncombo x4\ncombo x8' },
  { nome: 'C++', onde: 'Roda no executor isolado (g++, C++20)', cod: '#include <iostream>\n#include <vector>\n\nint main() {\n  std::vector<int> xp{10, 20, 30};\n  int total = 0;\n  for (int v : xp) total += v;\n  std::cout << "Total: " << total << " XP\\n";\n}', saida: 'Total: 60 XP' },
  { nome: 'C#', onde: 'Roda no executor isolado (.NET 8)', cod: 'var linguagens = new[] { "Java", "C#", "SQL" };\nforeach (var l in linguagens)\n{\n    Console.WriteLine($"{l} desbloqueada");\n}', saida: 'Java desbloqueada\nC# desbloqueada\nSQL desbloqueada' },
  { nome: 'Python', onde: 'Roda no executor isolado (Python 3.12)', cod: 'dias = ["seg", "ter", "qua"]\nfor i, dia in enumerate(dias, start=1):\n    print(f"{dia}: ofensiva de {i} dia(s)")', saida: 'seg: ofensiva de 1 dia(s)\nter: ofensiva de 2 dia(s)\nqua: ofensiva de 3 dia(s)' },
  { nome: 'JavaScript', onde: 'Roda no seu navegador (Web Worker, limite de 3 s)', cod: 'const zolack = { nome: "Zolack", poder: "compilar" };\nconst fala = `${zolack.nome} pronto para ${zolack.poder}!`;\nconsole.log(fala.toUpperCase());', saida: 'ZOLACK PRONTO PARA COMPILAR!' },
  { nome: 'TypeScript', onde: 'Roda no executor isolado (node, tipos removidos)', cod: 'type Fase = { nome: string; xp: number };\nconst fases: Fase[] = [\n  { nome: "Variáveis", xp: 10 },\n  { nome: "Laços", xp: 20 },\n];\nconst total = fases.reduce((s, f) => s + f.xp, 0);\nconsole.log(`Total: ${total} XP`);', saida: 'Total: 30 XP' },
  { nome: 'SQL', onde: 'Roda no seu navegador (SQLite em WebAssembly)', cod: "CREATE TABLE alunos (nome TEXT, xp INT);\nINSERT INTO alunos VALUES ('Ana', 120), ('Rui', 80), ('Bia', 150);\nSELECT nome, xp FROM alunos\nWHERE xp > 100\nORDER BY xp DESC;", saida: 'Bia|150\nAna|120' },
];
const PALAVRAS = /\b(public|class|static|void|int|for|foreach|return|const|let|var|new|def|in|type|SELECT|FROM|WHERE|ORDER|BY|DESC|CREATE|TABLE|INSERT|INTO|VALUES|TEXT|INT|auto|string|number|start)\b/;
function realcar(linha) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const re = /(\/\/.*$|#include.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|\b(\d+)\b|\b([A-Za-z_]\w*)\b(?=\s*\()|\b([A-Za-z_]\w*)\b/g;
  let out = '', ult = 0, m;
  while ((m = re.exec(linha))) {
    out += esc(linha.slice(ult, m.index));
    const [txt, com, str, num, fun, pal] = m;
    if (com) out += `<span class="c">${esc(com)}</span>`;
    else if (str) out += `<span class="s">${esc(str)}</span>`;
    else if (num) out += `<span class="n">${num}</span>`;
    else if (fun) out += PALAVRAS.test(fun) ? `<span class="k">${fun}</span>` : `<span class="f">${fun}</span>`;
    else if (pal) out += PALAVRAS.test(pal) ? `<span class="k">${pal}</span>` : esc(pal);
    else out += esc(txt);
    ult = re.lastIndex;
  }
  return out + esc(linha.slice(ult));
}
function montarEditor() {
  const abas = $('#ed-abas'), cod = $('#ed-codigo'), out = $('#ed-saida'), onde = $('#ed-onde'), bt = $('#ed-executar');
  let atual = 0, rodando = null;
  EXEMPLOS.forEach((ex, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ed-aba'; b.textContent = ex.nome; b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', () => abrir(i));
    abas.append(b);
  });
  function abrir(i) {
    atual = i; rodando?.kill(); rodando = null; bt.disabled = false;
    $$('.ed-aba', abas).forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    const ex = EXEMPLOS[i];
    cod.innerHTML = ex.cod.split('\n').map((l) => `<span class="l">${realcar(l) || ' '}</span>`).join('');
    onde.textContent = ex.onde;
    out.innerHTML = '<span style="color:#5f8a72">Toque em Executar.</span>';
    if (!reduzido) gsap.from($$('.l', cod), { opacity: 0, x: -12, stagger: 0.025, duration: 0.35, ease: 'power2.out' });
  }
  bt.addEventListener('click', () => {
    const ex = EXEMPLOS[atual];
    bt.disabled = true;
    arena?.reagir('raio'); arena?.glitch(0.4);
    out.innerHTML = '<span style="color:#5f8a72">$ executando ' + ex.nome + '...</span>\n';
    const alvo = document.createElement('span'); out.append(alvo);
    const fimTxt = () => { out.insertAdjacentHTML('beforeend', '\n<span class="st">OK</span>'); bt.disabled = false; };
    if (reduzido) { alvo.textContent = ex.saida; fimTxt(); return; }
    const o = { n: 0 };
    rodando = gsap.timeline()
      .to({}, { duration: 0.55 })
      .to(o, { n: ex.saida.length, duration: Math.min(1.6, 0.4 + ex.saida.length * 0.025), ease: 'none', onUpdate: () => { alvo.textContent = ex.saida.slice(0, Math.round(o.n)); } })
      .call(fimTxt);
  });
  abrir(0);
}
montarEditor();
