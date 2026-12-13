# Guia de manutenção do CodeCK

Produto: **CodeCK** (Conscious Knowledge). Textos de produto em PT-BR e inglês. Não use travessões em textos do produto nem na documentação.

## Mapa do código

- `backend/src/main/java/br/com/ck/codeck/`
  - `identity/`: contas, sessões (cookie `codeck_session`, hash no banco), CSRF double-submit (`codeck_csrf` + `X-CSRF-Token`), papéis (`@RequireRole`), Google OIDC, e-mail (outbox local ou SMTP)
  - `learner/`: identidade de estudante separada da conta; adoção do progresso anônimo (cookie `codeck_learner`); `/api/me/*`
  - `content/`: contrato e validação (`ContentValidator`, espelhado em `scripts/validate-content.mjs`), versões imutáveis, publicação, modelos do estudante sem gabarito (`StudentViews`), catálogo e aulas
  - `study/`: correção (`Grader`, normalização em `content/Answers`), tentativas idempotentes (`AttemptService`), prática, diagnóstico, sincronização
  - `progress/`: progresso por aula (`lesson_progress`, chave do protótipo), desbloqueio, domínio, revisão espaçada, recomendação determinística
  - `gamification/`: XP (chaves idempotentes), ofensiva por replay, conquistas, certificados, compartilhamento
  - `notify/`: preferências, lembretes, Web Push (JDK puro)
  - `privacy/`, `admin/`, `executor/` (cliente e Laboratório), `demo/` (comércio isolado, tabelas `demo_*`)
- `backend/src/main/resources/db/migration`: Flyway do TiDB/MySQL e do H2. `backend/src/main/resources/db/postgresql`: Flyway do PostgreSQL (Neon), escolhido sozinho pelo `FlywayConfig`. Nunca edite uma migração já aplicada; toda mudança de schema entra nas duas pastas com o mesmo `V<n>__descricao`. Mantenha compatível com TiDB (sem `CREATE TABLE ... SELECT`, sem FKs obrigatórias), com H2 em modo MySQL e com PostgreSQL (`TIMESTAMPTZ(3)` no lugar de `DATETIME(3)`, `BOOLEAN`, `TEXT`). Mudou a estrutura até V3? Atualize também `migration/neon-postgres/01_estrutura_postgres.sql` (o `PostgresSchemaParityTest` confere).
- `migration/neon-postgres/`: backup do TiDB, cópia para o Neon e conferência linha a linha (veja o README da pasta).
- `frontend/src`: `pages/` (telas), `components/` (ExerciseView/Runner, editor, Zolack), `lib/` (api, offline IndexedDB por conta, sync, correção offline), `i18n/` (catálogos com fallback para pt-BR).
- `frontend/public/inicio/`: página de apresentação estática (HTML, CSS e JS puros, three.js e GSAP locais, Zolack em `modelos/`: `zolack.glb` no computador e `zolack-leve.glb` no celular, otimizados a partir de `assets/brand/Zolack-articulado.glb`). A API entrega essa página na raiz (`WebConfig`) e o Vite faz o mesmo em `dev` e `preview`; as rotas do app continuam no `index.html`. Fica fora do pré-cache do service worker. Botões levam a `/entrar`, `/cadastro` e `/aulas/html-estrutura`.
- `executor/`: servidor HTTP sem dependências. Dois modos: contêiner Docker descartável (`CODECK_EXECUTOR_ISOLATION=docker`, padrão) ou processo isolado com bubblewrap, usuário sem privilégios e limites (`process`, imagem `executor/Dockerfile.render`, para hospedar sem Docker; hoje o site publicado não usa executor). A correção manda todos os testes de um exercício numa chamada (`batch`): compila uma vez e roda cada entrada.
- Correção por IA: com `GEMINI_API_KEY`, `study/AiCodeReviewer` substitui o executor na correção dos exercícios `code` (o Gemini prevê a saída; a API compara com o gabarito). É o modo do site publicado.

## Regras que não podem regredir

1. Progresso: nunca rebaixar uma aula concluída; `lesson_progress (learner_id, lesson_id)` é a chave do protótipo.
2. Idempotência: toda tentativa e evento usa `clientEventId`; XP usa `xp_events.event_key` único; ofensiva é recalculada a partir de `activity_days`. Gravação que pode colidir com chave única passa por `Savepoints.isolate(...)` antes do `catch (DuplicateKeyException)`: no PostgreSQL, uma duplicata sem savepoint aborta a transação inteira.
3. Isolamento: todo dado do estudante sai de `CurrentUser`; nunca aceite `learnerId`/`userId` vindo do cliente.
4. Modelos do estudante não expõem `answer`, `accept`, `bugLine`, `feedback` nem testes ocultos.
5. Comércio demo não altera acesso educacional e só aceita chaves `sk_test_`.
6. Código de estudante só roda no executor isolado; a API nunca executa código.
7. Segredos só no ambiente ou no cofre do provedor; `.env` e bancos locais ficam fora do Git.
8. Exercício visto não reaparece: a aula mostra só inéditos e, no fim da sessão, os erros a corrigir (sem "tentar de novo"); aula concluída vira resumo; o Praticar só sorteia exercícios nunca tentados (`PracticeService.seen`, que trata exercício de código e sua atividade equivalente como o mesmo). Exercícios de código podem ser pulados por 1 hora ("Não posso programar agora", `lib/codePause.ts`), trocando pela atividade equivalente.

## Como produzir conteúdo

1. Leia `docs/AUTORIA.md`. IDs estáveis e prefixados pelo curso; bilíngue; `variants` em ao menos metade dos exercícios; `code` sempre com `alternative`.
2. Escreva ou edite `content/courses/<curso>.json`. Para mudar um curso publicado, aumente `version` e preencha `changelog`.
3. Confira saídas e soluções executando o código (java, gcc, g++, python3, node; C# pela imagem do executor).
4. Rode `npm run content:check` e `cd backend && ./mvnw test -Dtest=ContentFilesTest`.
5. Publique sem rebuild: `node scripts/import-content.mjs <arquivo> --publish` (papel ADMIN) ou pela tela Administração. Na carga inicial, a API publica versões novas de `content/` automaticamente.
6. Partes escritas separadamente: `node scripts/merge-course-parts.mjs content/courses/x.json content/parts/x-parte.json`.

## Verificação antes de entregar

- `cd backend && ./mvnw verify`
- `cd frontend && npx tsc -b && npm test && npm run build`
- Com API + executor + Vite no ar: `cd frontend && npm run e2e && node e2e/a11y.mjs`
- Mudanças de SQL: repita os testes do backend contra TiDB e contra PostgreSQL (comandos nos jobs `backend-tidb` e `backend-postgres` de `.github/workflows/ci.yml`). SQL portável: nada de `ON DUPLICATE KEY`, `INSERT IGNORE`, `IFNULL`, crases ou `LIMIT a, b`; booleano compara com `TRUE`/`FALSE`; em ordenação por coluna que aceita nulo, deixe a posição do nulo explícita.
