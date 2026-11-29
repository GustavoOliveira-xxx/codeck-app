# Laboratório de design 2: tema escuro, movimento e ofensiva

Rota no app: `/design-lab/v2` (sem login, nada é gravado). O lab 1 continua em `/design-lab` e o Laboratório de programação em `/laboratorio`.

## O que dá para testar

- **Três direções no tema escuro**, com a mesma aula real de HTML (`html-estrutura`, exercício 5 de 5, depuração). Trocar de direção mantém o exercício no mesmo ponto.
  - Manual de campo: sumário na margem, esqueleto anotado, fita dourada de "onde parei".
  - Bancada de programação: código, aba do navegador, validador e árvore do documento juntos, também no celular.
  - Oficina do Zolack: o visor do peito do personagem mostra o diagnóstico e a pista marca a região do erro sem entregar a linha.
- **Cenas com repetição**: Aprender, Retomar, Erro, Dica, Acerto e Ofensiva, mais "Repetir cena".
- **Botões com espessura** (Verificar, Continuar, Tentar de novo): a face desce e a sombra encurta ao apertar; volta com impulso. Funciona com toque, mouse e teclado (Espaço e Enter).
- **Erro que dirige o olhar**: a parte corrigível (linha ou correção) balança, ganha anel dourado e o rótulo "Corrija aqui". "Tentar de novo" limpa só a parte errada e põe o foco nela.
- **Intensidades por evento** (clique, acerto, erro, comemoração): expressivo, exagerado ou reduzido, escolhidos de forma independente. A seção "Movimento" mostra as intensidades lado a lado, com botões para repetir cada evento e a sequência inteira. O movimento reduzido mantém o significado por texto, ícone e estado do controle, e é o padrão quando o sistema pede movimento reduzido.
- **Ofensiva**: bloco único em Aprender (contador, ícone, estado de hoje e Continuar aula). Tocar no contador abre histórico de 5 semanas, recorde e proteções. O simulador cobre dia pendente, primeira atividade (o contador muda na tela de conclusão, não antes), segunda aula no mesmo dia, uso de proteção e marco de 30 dias (comemoração grande uma vez por marco). O cálculo é um porte fiel de `StreakService.compute` (V1) com dados de demonstração.
- **Ícone próprio da ofensiva**: chama com o prompt `>_` recortado; os estados mudam de forma (cheio, vazado e tracejado, dentro do escudo, com raios, riscado) e continuam legíveis a 16 px e em preto e branco.
- **Zolack**: GIFs do projeto na maior parte das aparições (aceno em Aprender, pensando no erro e na dica, comemorando na conclusão, coração no acerto da Oficina; nada durante a leitura e a escolha da resposta). 3D só nos grandes momentos: pista (inclina, foca a lente e aponta) e marco de ofensiva (flexiona, ganha impulso, salta e abre os braços). A seção "Zolack" tem as duas cenas com rotação, linha do tempo com os tempos fortes, ritmo, intensidade, lugar (palco ou na tela) e o GIF equivalente ao lado.

## Zolack articulado

- O modelo aprovado `assets/brand/Zolack.glb` chega em 16 peças rígidas, sem esqueleto. `frontend/src/design-lab-v2/zolack/rig.ts` cria 17 articulações (raiz, quadril, cintura, pescoço, lente, ombros, punhos, dedos, quadris, joelhos e tornozelos) nos pontos de giro medidos nas peças e prende cada peça com `attach`, sem alterar a pose de repouso.
- As animações são poses-chave com curvas de antecipação, impulso e acomodação (`zolack/clipData.ts`); as pernas usam cálculo de flexão com o pé plantado.
- Para a web, o modelo é comprimido com meshopt (`frontend/public/zolack3d/zolack.glb`, 1,2 MB, mesma geometria e materiais) e o three.js só carrega quando a cena 3D abre. Sem WebGL, com economia de dados, pouca memória ou movimento reduzido, a cena usa o GIF ou a pose estática.
- `assets/brand/Zolack-articulado.glb` é o modelo com as articulações e as três animações (`pista`, `marco`, `repouso`) embutidas, para abrir em ferramentas 3D. Para regerar: com o Vite em 5173, `node frontend/e2e/export-zolack-rig.mjs`.

## Abrir localmente

```bash
cd frontend && npm ci && npm run lab2:build
```

```bash
cd frontend/dist-lab2 && python3 -m http.server 4181
```

Abra `http://127.0.0.1:4181/`. No celular na mesma rede, use o IP do computador no lugar de 127.0.0.1. O link "Abrir em tela cheia" (ou `#full=1` no endereço) mostra só a proposta, com o botão "Lab" para trocar direção, cena, cenário da ofensiva e movimento.

Pelo app: `cd frontend && npm run dev` e abra `http://127.0.0.1:5173/design-lab/v2`.

## Verificação e capturas

- `BASE_URL=http://127.0.0.1:4181/ npm run lab2:check`: fluxo completo nas três direções (celular com toque e desktop com mouse e teclado), cenários da ofensiva, repetição de eventos, movimento reduzido e axe (WCAG 2.1 AA).
- `BASE_URL=http://127.0.0.1:4181/ node e2e/design-lab-v2-shots.mjs`: gera as capturas desta pasta.
- Dados da aula: `node scripts/build-design-lab-v2-data.mjs` (modelo do estudante sem gabarito; a resposta do corretor fica separada e só o simulador de correção a lê).

| Captura | O que compara |
|---|---|
| `comparar-aprender-celular.png` | Bloco da ofensiva com Continuar aula |
| `comparar-erro-celular.png` | Olhar dirigido à parte corrigível |
| `comparar-dica-celular.png` | Dica (visor do Zolack na Oficina) |
| `comparar-ofensiva-celular.png` | Conclusão com o contador passando de 18 para 19 |
| `comparar-erro-pb.png` | As três direções em preto e branco |
| `comparar-erro-desktop.png`, `comparar-dica-desktop.png` | Desktop, com o Zolack 3D na pista da Oficina |
| `marco-3d-e-gif.png` | Marco de 30 dias em 3D e em GIF |

## Recomendação

Manual de campo como base, com a faixa de resultado da Bancada nos exercícios de código e depuração e o visor da Oficina só para a pista. Movimento: clique, acerto e erro expressivos; comemoração exagerada, reservada para fim de aula e marcos. Zolack em GIF no dia a dia e em 3D no marco de ofensiva. O redesign do restante do app espera a escolha do proprietário.
