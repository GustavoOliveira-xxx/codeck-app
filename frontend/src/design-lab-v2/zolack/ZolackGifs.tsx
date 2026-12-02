import { useId, useState, type ReactNode } from 'react';
import { Icon } from '../../design-lab/icons';
import { ZOLACK_DESKTOP_MIN, ZOLACK_GIFS, ZOLACK_MOVES, ZOLACK_SIZES, type ZolackMove, type ZolackSize } from '../../lib/zolack';
import { ZGif } from '../ui';
import { Z_ALL, Z_DEFAULT, Z_QUIET, Z_SPOTS, type ZConfig } from './spots';

const BASE = import.meta.env.BASE_URL;
const SIZE_LABEL: Record<ZolackSize, string> = { sm: 'Ao lado da explicação (dica, erro)', md: 'Cumprimento (Aprender)', lg: 'Comemoração (conclusão, marco)' };
const sec = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} s`;

/** Celular de 390 px em tamanho real (sem escala), para ver o gesto inteiro e os controles. */
function Phone({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure className="zg-phone">
      <figcaption>{title}</figcaption>
      <div className="zg-phone-screen">{children}</div>
    </figure>
  );
}

/**
 * Aba Zolack: os cinco GIFs originais, os tamanhos de cada momento, a comparação com o tamanho original e a escolha
 * do GIF de cada momento. Tudo aqui é exibido em px reais (as prévias em moldura do Estúdio são reduzidas para caber).
 */
export function ZolackGifs({ z, setZ, original, setOriginal, still, setStill }: {
  z: ZConfig; setZ: (c: ZConfig) => void; original: boolean; setOriginal: (v: boolean) => void; still: boolean; setStill: (v: boolean) => void;
}) {
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [focus, setFocus] = useState<ZolackMove>('wave');
  const di = device === 'mobile' ? 0 : 1;
  const hid = useId();
  const width = (size: ZolackSize, move: ZolackMove) => (original ? ZOLACK_GIFS[move].w : ZOLACK_SIZES[size][di]);

  return (
    <div className={`zg${original ? ' is-original' : ''}`}>
      <div className="zg-bar" role="group" aria-label="Como exibir">
        <button type="button" className={`lab-btn${original ? ' lab-btn-strong' : ''}`} aria-pressed={original} onClick={() => setOriginal(!original)}>
          <Icon name="eye" size={16} /> Ver no tamanho original
        </button>
        <fieldset className="seg"><legend>Tamanho da tela</legend>
          {([['mobile', 'Celular'], ['desktop', 'Desktop']] as const).map(([id, l]) => (
            <label key={id}><input type="radio" name="zg-dev" checked={device === id} onChange={() => setDevice(id)} disabled={original} /><span>{l}</span></label>
          ))}
        </fieldset>
        <label className="lab-toggle"><input type="checkbox" checked={still} onChange={(e) => setStill(e.target.checked)} /> Movimento reduzido (quadro parado)</label>
        <p className="zg-status" aria-live="polite">
          {original ? 'Cada GIF aparece com a largura do arquivo (cerca de 315 px).' : `Tamanho de ${device === 'mobile' ? 'celular' : `desktop (a partir de ${ZOLACK_DESKTOP_MIN} px de largura)`}.`}
          {' '}Vale também para a prévia do Estúdio.
        </p>
      </div>

      <section className="zg-sec" aria-labelledby={`${hid}-g`}>
        <h3 id={`${hid}-g`}>Os cinco GIFs originais</h3>
        <p className="lab-lead">Arquivos do pacote aprovado, sem conversão. A largura muda com a tela; a altura segue a proporção de cada arquivo e a velocidade é a original. O quadro parado vem do próprio GIF.</p>
        <div className="zg-grid">
          {ZOLACK_MOVES.map((m) => {
            const g = ZOLACK_GIFS[m];
            return (
              <figure key={m} className="zg-card" data-on={focus === m ? '' : undefined}>
                <div className="zg-stage"><ZGif move={m} px={original ? g.w : ZOLACK_SIZES.md[di]} still={still} original={original} /></div>
                <figcaption>
                  <button type="button" className="zg-name" aria-pressed={focus === m} onClick={() => setFocus(m)}>{g.label}</button>
                  <span>{g.file}.gif · {g.w} × {g.h} px · {g.frames} quadros · {sec(g.ms)} por volta</span>
                  <span>Quadro parado: {g.stillFrame + 1} de {g.frames}</span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </section>

      <section className="zg-sec" aria-labelledby={`${hid}-s`}>
        <h3 id={`${hid}-s`}>Tamanhos de exibição: {ZOLACK_GIFS[focus].label}</h3>
        <p className="lab-lead">Celular e desktop lado a lado com o arquivo original. Nenhum tamanho passa da largura do arquivo, então o navegador só reduz.</p>
        <div className="zg-sizes">
          {(['sm', 'md', 'lg'] as const).map((s) => (
            <figure key={s} className="zg-size">
              <div className="zg-stage"><ZGif move={focus} px={width(s, focus)} still={still} original={original} /></div>
              <figcaption><b>{SIZE_LABEL[s]}</b><span>{ZOLACK_SIZES[s][0]} px no celular · {ZOLACK_SIZES[s][1]} px no desktop</span></figcaption>
            </figure>
          ))}
          <figure className="zg-size zg-size-orig">
            <div className="zg-stage"><ZGif move={focus} px={ZOLACK_GIFS[focus].w} still={still} original /></div>
            <figcaption><b>Original</b><span>{ZOLACK_GIFS[focus].w} × {ZOLACK_GIFS[focus].h} px</span></figcaption>
          </figure>
        </div>
      </section>

      <section className="zg-sec" aria-labelledby={`${hid}-p`}>
        <h3 id={`${hid}-p`}>No celular de 390 px, em tamanho real</h3>
        <p className="lab-lead">Aceno na tela Aprender e comemoração na conclusão. Confira se o gesto aparece inteiro e se dá para ler e tocar nos botões.</p>
        <div className="zg-phones">
          <Phone title="Aprender">
            <div className="zg-card-ui">
              <div className="zg-greet">
                <p className="zg-kicker">Continue a leitura</p>
                <ZGif move="wave" px={width('md', 'wave')} still={still} original={original} />
              </div>
              <p className="zg-streak">18 dias · <span>Hoje pendente</span></p>
              <p className="zg-h">Estrutura de um documento HTML</p>
              <p className="zg-sub">HTML · 6 min · continue de onde parou</p>
              <button type="button" className="zg-btn">Continuar aula</button>
            </div>
          </Phone>
          <Phone title="Aula concluída">
            <div className="zg-card-ui zg-done">
              <p className="zg-ok">Aula concluída</p>
              <p className="zg-h">Estrutura de um documento HTML</p>
              <p className="zg-sub">+20 XP · 19 dias seguidos</p>
              <ZGif move="celebrate" px={width('lg', 'celebrate')} still={still} original={original} />
              <button type="button" className="zg-btn">Próxima aula</button>
              <button type="button" className="zg-btn zg-btn-ghost">Voltar ao curso</button>
            </div>
          </Phone>
          <Phone title="Erro, com o GIF ao lado da explicação">
            <div className="zg-card-ui">
              <div className="zg-fb">
                <ZGif move="think" px={width('sm', 'think')} still={still} original={original} className="z-aside" />
                <p className="zg-fb-t">Quase lá</p>
                <p>A linha está certa, mas a correção não. O title mora no head, não no body.</p>
              </div>
              <button type="button" className="zg-btn zg-btn-bad">Tentar de novo</button>
            </div>
          </Phone>
        </div>
      </section>

      <section className="zg-sec" aria-labelledby={`${hid}-b`}>
        <h3 id={`${hid}-b`}>Marca</h3>
        <p className="lab-lead">As marcas não animam: o movimento do personagem fica só com os GIFs. A primeira logo, em imagem, aparece apenas como peça expressiva na abertura do app.</p>
        <div className="zg-brand">
          <figure className="zg-card zg-brand-main">
            <div className="zg-brand-stage"><img src={`${BASE}brand/codeck-arena.svg`} alt="CodeCK" width={300} height={120} /></div>
            <figcaption><b>CodeCK Arena</b><span>SVG aprovado: cabeça mecânica e nome em Barlow Condensed. Cabeçalho do app.</span></figcaption>
          </figure>
          <figure className="zg-card">
            <div className="zg-brand-stage"><img src={`${BASE}brand/zolack-cabeca.svg`} alt="Cabeça mecânica do Zolack" width={120} height={120} /></div>
            <figcaption><b>Cabeça mecânica</b><span>SVG aprovado. Ícone do app, favicon e atalho na tela inicial.</span></figcaption>
          </figure>
          <figure className="zg-card">
            <div className="zg-brand-stage"><img src={`${BASE}logo-320.png`} alt="Primeira logo do CodeCK, com o Zolack sobre o escudo" width={160} height={167} /></div>
            <figcaption><b>Primeira logo</b><span>Imagem. Só como demonstração expressiva, na abertura do app (Landing).</span></figcaption>
          </figure>
        </div>
      </section>

      <section className="zt-spots" aria-labelledby={`${hid}-m`}>
        <div className="zt-spots-head">
          <h3 id={`${hid}-m`}>Onde o Zolack aparece na prévia</h3>
          <div className="zt-quick">
            <button type="button" className="lab-btn" onClick={() => setZ(Z_QUIET)}>Só cumprimento e comemoração</button>
            <button type="button" className="lab-btn lab-btn-strong" onClick={() => setZ(Z_DEFAULT)}>Recomendado</button>
            <button type="button" className="lab-btn" onClick={() => setZ(Z_ALL)}>Em todos os momentos</button>
          </div>
        </div>
        <p className="lab-lead">Escolha o GIF de cada momento. A prévia ao lado usa essa configuração: erre, peça dica e conclua a aula.</p>
        <div className="zt-spot-grid">
          {Z_SPOTS.map((spot) => (
            <fieldset key={spot.id} className="zt-spot">
              <legend>{spot.label}</legend>
              <p>{spot.detail} {ZOLACK_SIZES[spot.size][0]} px no celular, {ZOLACK_SIZES[spot.size][1]} px no desktop.</p>
              <div className="zt-spot-opts">
                {spot.options.map((o) => (
                  <label key={o.id} className={`zt-opt k-${o.kind}`}>
                    <input type="radio" name={`zs-${spot.id}`} checked={z[spot.id] === o.id} onChange={() => setZ({ ...z, [spot.id]: o.id })} />
                    <span>{o.gif ? <ZGif move={o.gif} px={48} still={z[spot.id] !== o.id} decorative /> : <i className="zt-none" aria-hidden="true">·</i>}{o.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </section>
    </div>
  );
}
