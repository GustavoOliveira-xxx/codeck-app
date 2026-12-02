# Laboratório de design: estúdio do CodeCK

Rota no app: `/design-lab/v2` (sem login, nada é gravado). O lab 1 continua em `/design-lab` e o Laboratório de programação em `/laboratorio`.

A aula é a mesma em todas as opções: Estrutura de um documento HTML, exercício 5 de 5 (depuração). Trocar qualquer opção mantém o exercício no mesmo ponto.

## Como usar

1. Na aba **Estúdio**, escolha uma combinação pronta ou monte a sua.
2. Toque em **Tocar o fluxo completo**, ou faça a aula você mesmo: erre, peça a dica e acerte.
3. Ajuste **Animações** e **Zolack**. Depois, em **Minha escolha**, copie o resumo ou o link.

O botão "Tela cheia (celular)" abre só a prévia. Nela, o botão **Lab** troca a combinação, a interface, a cena, o cenário da ofensiva e o fundo.

## O que dá para escolher

- **Combinações prontas (8):** Foco no estudo (recomendada), Duolingo total, Hacker noturno, Fliperama, Oficina do Zolack, Bancada serena, Brasa e Mínimo e acessível. Cada uma aplica interface, paleta, botões, fundo, animações e Zolack de uma vez.
- **Interfaces (6):**
  - Manual de campo: sumário na margem, código anotado e marca de leitura.
  - Bancada de programação: código, aba do navegador, validador e árvore juntos.
  - Oficina do Zolack: o visor do personagem mostra a pista.
  - Trilha: caminho de aulas em zigue-zague e lição em tela de foco.
  - Terminal: console com comandos e validador em log.
  - Arcade: HUD neon com nível, combo e fases.
- **Paletas (6):** ametista, galáxia, synthwave, matrix, brasa e alto contraste.
- **Botões (4):** espesso, pílula, neon e pixel. Funcionam com toque, mouse e teclado.
- **Texto e cantos:** tamanho normal ou grande; cantos arredondados ou retos.
- **Fundos animados (9):** nenhum, chuva de código, constelação (grafo), grade synthwave, aurora, símbolos de código, circuito, galáxia e fluxo binário.
  - O fundo reage ao clique, à escolha, ao acerto (onda verde), ao erro (glitch), à dica e à comemoração.
  - Tem intensidade suave, média ou intensa e pode se acalmar durante a aula.
- **Animações (12 eventos, com vários estilos cada):**
  - Eventos: clique, escolha de opção, acerto, erro, dica, barra de progresso, XP, contador da ofensiva, comemoração, troca de tela, entrada dos elementos e entrada do Zolack.
  - Estilos com tema de programação (marcados com `</>`): compilou, glitch, sublinhado do compilador, bug caminhando, digitação, scanner, carregamento retrô, odômetro, chaves voando, chuva de código, raios e varredura de código.
  - Ajustes globais: intensidade (suave, expressiva, exagerada), velocidade (lenta, normal, rápida) e movimento reduzido.
  - O movimento reduzido mantém o significado por texto, ícone e estado do controle.
- **Ofensiva:**
  - Bloco único em Aprender com contador, ícone próprio, estado de hoje e Continuar.
  - Tocar no contador abre histórico, recorde e proteções.
  - Simulador com as regras da V1: dia pendente, primeira aula do dia, segunda aula, uso de proteção e marco de 30 dias.

## Zolack

O personagem usa exclusivamente os cinco GIFs originais aprovados (`frontend/public/zolack/`), sem conversão: `acenar`, `pensar`, `comemorar`, `repouso` e `carinho`. Não há cenas 3D, reações em SVG ou imagens WebP do mascote no lab nem no app.

Marcas estáticas (sem animação), copiadas sem alteração de `assets/brand/marca/` para `frontend/public/brand/`:

| Peça | Arquivo | Onde aparece |
|---|---|---|
| CodeCK Arena (cabeça mecânica e nome em Barlow Condensed) | `brand/codeck-arena.svg` | Cabeçalho do app e do lab |
| Cabeça mecânica | `brand/zolack-cabeca.svg` | Favicon, ícones do app instalado (`icons/`, gerados a partir do SVG) e logo da Bancada |
| Primeira logo (imagem) | `logo-320.png` | Só como demonstração expressiva, na abertura do app (Landing) |

A fonte da marca (`assets/brand/fonte/BarlowCondensed-Bold.ttf`, licença OFL) já vem convertida em contornos no SVG; o app não precisa carregá-la.

| Momento | GIF | Largura no celular | Largura no desktop |
|---|---|---|---|
| Aprender (cumprimento) | acenar | 160 px | 200 px |
| Dica, erro e acerto (ao lado da explicação) | pensar, carinho | 112 px | 136 px |
| Aula concluída e marco (comemoração) | comemorar | 200 px | 240 px |

- **Proporção e velocidade:** largura responsiva e altura automática pela proporção de cada arquivo; a velocidade é a do GIF. Nenhum tamanho passa da largura do arquivo (cerca de 315 px), então o navegador só reduz. Sem zoom por `transform`, esticamento, filtros ou ampliação artificial; a entrada "pular" só desloca.
- **Sem salto de layout:** o espaço do GIF fica reservado (`aspect-ratio`) antes de carregar e, na conclusão, antes de ele entrar na sequência.
- **Movimento reduzido:** entra um quadro parado extraído do próprio GIF (`*-parado.png`, quadro listado em `frontend/src/lib/zolack.ts`).
- **Aba Zolack:** mostra os cinco GIFs, os três tamanhos de cada um ao lado do original, um celular de 390 px em tamanho real (aceno, comemoração e erro) e a escolha do GIF de cada momento. O botão **Ver no tamanho original** troca todas as exibições da aba e da prévia pela largura do arquivo.

## Abrir localmente

```bash
cd frontend && npm ci && npm run lab2:build
```

```bash
cd frontend/dist-lab2 && python3 -m http.server 4181
```

Abra `http://127.0.0.1:4181/`. Para abrir no celular na mesma rede, use o IP do computador. Pelo app: `cd frontend && npm run dev` e abra `http://127.0.0.1:5173/design-lab/v2`.

## Verificação e capturas

- `BASE_URL=http://127.0.0.1:4181/ npm run lab2:check` cobre:
  - o fluxo completo nas seis interfaces (celular com toque, desktop com mouse e teclado);
  - o código consertado no acerto, com o GIF ao lado da explicação e o botão à vista;
  - combinações prontas, fluxo automático, galeria, aba Zolack (tamanho original) e cenários da ofensiva;
  - que o Zolack só usa os cinco GIFs originais;
  - o movimento reduzido (quadro parado do próprio GIF);
  - o axe (WCAG 2.1 AA) nas cinco abas e nas telas principais das seis interfaces.
- `BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-shots.mjs` gera as capturas desta pasta.

| Captura | O que mostra |
|---|---|
| `interfaces-aprender.png`, `interfaces-erro.png`, `interfaces-conclusao.png` | As seis interfaces lado a lado em cada momento |
| `interfaces-pb.png` | As seis em preto e branco |
| `combinacoes-prontas.png` | As oito combinações prontas aplicadas |
| `aba-estudio.png`, `aba-animacoes.png`, `aba-zolack.png`, `aba-ofensiva.png` | O lab em si |

## Recomendação

A combinação **Foco no estudo**:

- **Interface e fundo:** Manual de campo em ametista, com fundo aurora suave que se acalma na aula.
- **Animações:** base espessa, escolha com brilho, check desenhado, erro que só balança, holofote na dica, orbes de XP, chama na ofensiva e confete no fim.
- **Zolack:** os GIFs aprovados: aceno grande em Aprender, pensando ao lado da dica e do erro e comemorando na conclusão e no marco.

O redesign do restante do app espera a escolha do proprietário.
