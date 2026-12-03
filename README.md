# CodeCK

Plataforma gratuita da **Conscious Knowledge** para aprender, treinar e revisar programação em sessões curtas, no celular e no computador. Monorepo com Java 21 + Spring Boot (API), React + TypeScript + Vite (PWA), TiDB Cloud (MySQL compatível) e H2 para desenvolvimento rápido.

| Pasta | Conteúdo |
|---|---|
| `backend/` | API REST (Swagger em `/swagger-ui.html`), migrações Flyway, regras de estudo, gamificação, contas, privacidade e comércio demo |
| `frontend/` | PWA (Aprender, Praticar, Laboratório, Perfil, administração e loja demo), testes E2E e de acessibilidade |
| `executor/` | Executor isolado de código (processo separado; contêineres Docker sem rede ou, no Render, processos isolados com bubblewrap) |
| `content/` | Cursos, diagnóstico e trilhas no contrato JSON de autoria |
| `docs/` | Autoria, operação, execução de código e checklist da V1 |
| `infrastructure/` | Certificado público da CA do TiDB Cloud |
| `assets/brand/` | Logo original, pacote original do Zolack, marcas aprovadas em SVG (`marca/`) e a fonte da marca (`fonte/`) |

## Rodar localmente

Requisitos: Java 21, Node 22. Docker só para o executor de código (opcional) e para o TiDB local.

```bash
cd backend && ./mvnw spring-boot:run
```

A API sobe na porta 8080 com H2 em arquivo (`backend/data/`), publica o conteúdo de `content/` e cria contas fictícias (`admin@codeck.local`, `editor@codeck.local`, `estudante@codeck.local`, `recrutador@codeck.local`, senha `codeck-dev-123`, só no perfil padrão).

```bash
cd frontend && npm ci && npm run dev
```

Abra `http://127.0.0.1:5173`. O Vite encaminha `/api` para a API (use `CODECK_PORT=18085` se a API estiver em outra porta). E-mails de verificação e recuperação aparecem em `http://127.0.0.1:5173/dev/caixa-de-saida`.

Executor de código (Java, C, C++, C#, Python, JavaScript, TypeScript e SQL no servidor):

```bash
docker build -t codeck-exec-csharp:1 executor/images/csharp
```

```bash
cd executor && ./mvnw -q package && java -jar target/codeck-executor-1.0.0.jar
```

Sem Docker, com os compiladores instalados na máquina (o mesmo modo usado no Render):

```bash
cd executor && CODECK_EXECUTOR_ISOLATION=process java -jar target/codeck-executor-1.0.0.jar
```

Sem o executor, os exercícios de código oferecem a atividade alternativa equivalente e o Laboratório continua rodando JavaScript, SQL e HTML/CSS no navegador.

### Com PostgreSQL (Neon)

Defina `SPRING_PROFILES_ACTIVE=postgres` e as mesmas variáveis `CODECK_DB_HOST` (endpoint direto do Neon, sem `-pooler`), `CODECK_DB_NAME`, `CODECK_DB_USER` e `CODECK_DB_PASSWORD`. O perfil usa TLS com `sslmode=verify-full` pelo truststore do Java. As migrações saem de `db/postgresql`. Num banco carregado por `migration/neon-postgres` (tabelas presentes, sem histórico do Flyway), a linha de base fica na versão 3 e só migrações novas rodam.

### Com TiDB

Defina `SPRING_PROFILES_ACTIVE=tidb` e `CODECK_DB_HOST`, `CODECK_DB_PORT`, `CODECK_DB_NAME`, `CODECK_DB_USER`, `CODECK_DB_PASSWORD` (modelo em `.env.example`). O perfil usa TLS com verificação de identidade. Para um TiDB local: `docker compose up --build` (veja `docker-compose.yml`). No Windows: `.\backend\iniciar-tidb.ps1 -Port 18085` pede as credenciais na primeira vez, guarda criptografadas para o seu usuário (DPAPI, arquivo ignorado pelo Git) e sobe a API.

## Testes

| Comando | O que cobre |
|---|---|
| `cd backend && ./mvnw verify` | 41 testes: autenticação, isolamento por conta e papel, progresso, idempotência, sincronização, ofensiva e fuso, publicação, webhooks, migração do protótipo, criptografia |
| `cd frontend && npm test` | Paridade da correção offline com o backend e fila offline por conta |
| `cd frontend && npm run e2e` | 22 cenários no navegador (precisa de API, executor e Vite rodando) |
| `cd frontend && node e2e/a11y.mjs` | axe-core WCAG 2.1 AA nos temas claro e escuro |
| `cd executor && CODECK_EXECUTOR_IT=1 ./mvnw verify` | Isolamento real do executor com Docker e no modo processo (rede, disco, tempo, memória, processos) |
| `npm run content:check` | Contrato de conteúdo |
| `python3 scripts/tidb_persistence_check.py prepare\|attempts\|verify` | Persistência no TiDB com reinício da API |

## Documentação

- [docs/PUBLICAR.md](docs/PUBLICAR.md): publicar por HTTPS no plano gratuito do Render com o TiDB Cloud, backup e verificação de persistência, instalar no Android e no iPhone e o que funciona offline
- [docs/AUTORIA.md](docs/AUTORIA.md): contrato JSON e fluxo rascunho, validação, prévia e publicação
- [docs/OPERACAO.md](docs/OPERACAO.md): ambientes, variáveis, integrações (Google, Stripe, e-mail, Web Push), deploy, logs, backup e restauração
- [docs/EXECUCAO.md](docs/EXECUCAO.md): matriz de execução por linguagem e limites do executor
- [docs/CHECKLIST-V1.md](docs/CHECKLIST-V1.md): status de cada critério de aceite e pendências
- [docs/design-lab/README.md](docs/design-lab/README.md): laboratório de design (três direções para a mesma aula, rota `/design-lab`)
- [docs/design-lab-v2/README.md](docs/design-lab-v2/README.md): estúdio de design (6 interfaces, paletas, fundos animados, catálogo de animações, ofensiva e Zolack com os GIFs originais, rota `/design-lab/v2`)
- [docs/MANUTENCAO.md](docs/MANUTENCAO.md): mapa do código, regras que não podem regredir e como produzir conteúdo
