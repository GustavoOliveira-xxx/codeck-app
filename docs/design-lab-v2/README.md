# Laboratório de design: estúdio do CodeCK

Rota no app: `/design-lab/v2` (sem login, nada é gravado). O lab 1 continua em `/design-lab` e o Laboratório de programação em `/laboratorio`.

A aula é a mesma em todas as opções: Estrutura de um documento HTML, exercício 5 de 5 (depuração). Trocar qualquer opção mantém o exercício no mesmo ponto.

## Como usar

1. Na aba **Estúdio**, escolha uma combinação pronta ou monte a sua.
2. Toque em **Tocar o fluxo completo**, ou faça a aula você mesmo: erre, peça a dica e acerte.
3. Ajuste **Animações** e **Zolack 3D**. Depois, em **Minha escolha**, copie o resumo ou o link.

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

## Zolack 3D

O modelo aprovado (`assets/brand/Zolack.glb`) ganhou 17 articulações em tempo de execução (`zolack/rig.ts`), sem alterar a pose de repouso. As cenas ficam em `zolack/clipData.ts`, e os efeitos de programação (painel holográfico, raio, teclado, escudo, bug, teletransporte e símbolos) em `zolack/fx.ts`.

| Cena | O que acontece | Momento sugerido |
|---|---|---|
| Raio compilador | Carrega a lente, dispara no bug, o código se conserta e aparece "BUG CORRIGIDO" | Acerto na depuração |
| Varredura | A lente escaneia o código e marca a região, sem entregar a linha | Dica |
| Compilar | Digita no teclado holográfico; trechos de código sobem e o carimbo diz "COMPILADO" | Aula concluída |
| Pega o bug | Um besouro voa até ele e é capturado entre as mãos | Erro |
| Escudo | Escudo hexagonal de proteção se forma em volta dele | Proteção usada |
| Deploy | Aparece por varredura, como um deploy, aterrissa e acena | Abrir o app |
| Marco | Flexiona, salta e abre os braços com chaves de código explodindo | Marco de ofensiva |
| Pista, Aceno, Repouso | Aponta a pista, cumprimenta, respira | Dica, Aprender, telas calmas |

- **Raio na prévia:** no acerto, o raio sai da lente do Zolack 3D e atravessa a tela até a linha 7. No impacto, o `<title>` sobe para dentro do `<head>`.
- **Onde ele aparece:** a aba Zolack 3D escolhe, para cada momento (Aprender, erro, dica, acerto, conclusão, marco e proteção), entre nenhum, GIF ou 3D.
- **Quando o 3D não abre:** sem WebGL, com economia de dados, pouca memória ou movimento reduzido, o app usa o GIF ou uma pose parada.
- **Carregamento:** o three.js e o modelo (1,2 MB comprimido) só carregam quando uma cena 3D aparece.
- **GLB exportado:** `assets/brand/Zolack-articulado.glb` traz as articulações e as 10 animações (só o movimento do corpo; os efeitos são do app). Para regerar, com o Vite em 5173: `node frontend/e2e/export-zolack-rig.mjs`.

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
  - o raio 3D consertando o código;
  - combinações prontas, fluxo automático, galeria, teatro 3D e cenários da ofensiva;
  - o movimento reduzido;
  - o axe (WCAG 2.1 AA) nas cinco abas e nas telas principais das seis interfaces.
- `BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-shots.mjs` gera as capturas desta pasta.

| Captura | O que mostra |
|---|---|
| `interfaces-aprender.png`, `interfaces-erro.png`, `interfaces-conclusao.png` | As seis interfaces lado a lado em cada momento |
| `interfaces-pb.png` | As seis em preto e branco |
| `combinacoes-prontas.png` | As oito combinações prontas aplicadas |
| `raio-na-aula.png` | Sequência do raio compilador na aula |
| `zolack-cenas-3d.png` | As cenas 3D no momento forte de cada uma |
| `aba-estudio.png`, `aba-animacoes.png`, `aba-ofensiva.png` | O lab em si |
| `marco-3d-e-gif.png` | Marco de 30 dias em 3D e em GIF |

## Recomendação

A combinação **Foco no estudo**:

- **Interface e fundo:** Manual de campo em ametista, com fundo aurora suave que se acalma na aula.
- **Animações:** base espessa, escolha com brilho, check desenhado, erro que só balança, holofote na dica, orbes de XP, chama na ofensiva e confete no fim.
- **Zolack:** GIF no dia a dia e 3D em três momentos: raio compilador, salto do marco e escudo.

O redesign do restante do app espera a escolha do proprietário.
