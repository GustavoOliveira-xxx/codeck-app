# Laboratório de design do CodeCK

Três direções visuais aplicadas à **mesma aula real** do catálogo (JavaScript · Fundamentos · "Laços de repetição"), para escolher uma antes de redesenhar o app inteiro. O laboratório não chama a API e não grava progresso: os estados são de demonstração e podem ser repetidos.

## Como abrir

- **No app**: com o frontend rodando (`npm run dev`), acesse `/design-lab`. Não exige login. O Laboratório de programação continua em `/laboratorio`.
- **Versão independente (sem API)**:

```bash
cd frontend && npm run lab:build && npm run lab:preview
```

Depois abra `http://127.0.0.1:4180/`. Abrir o `index.html` direto pelo explorador de arquivos não funciona, porque o navegador bloqueia módulos JavaScript em `file://`.

## O que dá para fazer

- **Proposta**: Manual de campo, Bancada de programação ou Oficina do Zolack, cada uma com duas frases sobre o que faz melhor e qual concessão exige.
- **Momento**: Aprender, Retomar, Erro, Dica, Correção e Progresso. Trocar de proposta mantém o momento, para comparar a mesma situação.
- **Dispositivo**: celular (390 px), desktop (1280 px) ou lado a lado. O layout de cada proposta responde à largura da moldura (container queries), igual a um aparelho de verdade.
- **Preto e branco**: confirma que as direções se distinguem sem cor.
- **Tela cheia**: acrescente `&full=1` ao endereço (ex.: `/design-lab#p=bancada&m=error&full=1`) para ver a proposta ocupando a janela real.
- **Interação real**: o código roda no navegador num Worker isolado, criado a cada execução. Edite, execute, veja o erro explicado, peça a dica e corrija. Soluções alternativas que produzem a saída certa também são aceitas.

## Capturas comparáveis

Os arquivos `comparar-<momento>-<dispositivo>.png` mostram as três propostas no mesmo momento: `home` (Aprender), `resume`, `error`, `hint` e `done`, no desktop (1440 px) e no celular (390 px). Os arquivos `-pb` repetem o momento de erro em preto e branco. Para regerar: `node e2e/design-lab-shots.mjs` com a prévia no ar e `BASE_URL`/`OUT` definidos.

## Decisões desta etapa

- **Mascote**: renderizações estáticas do modelo 3D aprovado (`assets/brand/Zolack.glb`, pose original, sem animação) em `frontend/public/zolack3d/`.
- **Emojis de interface**: removidos. Onde o texto basta, só texto (Manual). Onde o ícone ajuda, uma família própria (`src/design-lab/icons.tsx`, grade de 24, traço de 1,75), sempre decorativa e com nome acessível no controle.
- **Tela Aprender**: a retomada vem primeiro em todas as propostas. Ofensiva, recorde e proteções viram uma linha ou um medidor, não cartões próprios.
- **Acessibilidade**: axe-core WCAG 2.1 AA sem problemas sérios nas três propostas (celular e desktop), foco visível, navegação por teclado, ligaduras de código desligadas, quebra de linha do código em telas estreitas e preferência por movimento reduzido.
- **Recomendação**: Manual de campo, levando da Bancada o "ir para a linha" com a comparação entre esperado e obtido, e da Oficina o visor do Zolack para dica e celebração. A justificativa está na própria página do laboratório.
