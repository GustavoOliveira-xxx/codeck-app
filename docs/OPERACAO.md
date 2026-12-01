# Operação do CodeCK

## Ambientes

| Ambiente | Banco | E-mail | Pagamento demo | Executor | Como subir |
|---|---|---|---|---|---|
| Desenvolvimento rápido | H2 em arquivo (`backend/data/`) | Caixa de saída local (`/dev/caixa-de-saida`) | Gateway de teste local | Opcional (Docker local) | `./mvnw spring-boot:run` + `npm run dev` |
| Integração | TiDB Cloud (`SPRING_PROFILES_ACTIVE=tidb`) ou TiDB local (`docker compose up`) | Caixa de saída | Gateway local ou Stripe Sandbox | Docker local | variáveis de `.env.example` |
| Produção | TiDB Cloud (`tidb,prod`) | SMTP do provedor aprovado | Stripe Sandbox (somente `sk_test_`) | VM dedicada | imagem `Dockerfile` |

Configurações e dados ficam separados por ambiente. O perfil `prod` força cookies `Secure`, desliga contas fictícias e a rota `/api/dev/outbox`, e exige `CODECK_EXECUTOR_TOKEN`. O endereço público vem de `CODECK_PUBLIC_URL` ou, no Render, de `RENDER_EXTERNAL_URL`.

A primeira versão publicada segue [PUBLICAR.md](PUBLICAR.md): Render gratuito pelo blueprint `render.yaml`, TiDB Cloud existente e `CODECK_REQUIRE_EMAIL_VERIFICATION=false` enquanto não houver provedor de e-mail (a conta entra direto; "Esqueci minha senha" só funciona depois de configurar o SMTP).

## Variáveis

Modelo completo em `.env.example`, com a origem de cada valor. Segredos só no ambiente local (arquivo `.env`, ignorado pelo Git) ou no cofre do provedor de hospedagem. No Windows, `backend/iniciar-tidb.ps1` guarda as credenciais do TiDB criptografadas para o usuário.

## Topologia recomendada

**Mesma origem**: a imagem do `Dockerfile` serve a API e o build do frontend no mesmo domínio. Assim cookies de sessão, CSRF e o callback do Google funcionam sem CORS. Se o frontend for para a Cloudflare Pages e a API para outro domínio, configure um proxy `/api/*` na Cloudflare (Pages Functions ou regra de roteamento) para manter a mesma origem; não há CORS habilitado na API por padrão.

Proposta inicial a validar com o proprietário (custo recorrente zero):

| Peça | Proposta | Pontos a confirmar antes de escolher |
|---|---|---|
| API + frontend | Render (Web Service, plano gratuito, imagem `Dockerfile`; adotado na primeira versão, ver `render.yaml`) | O plano gratuito suspende após inatividade (partida a frio de dezenas de segundos), tem horas mensais limitadas e é descrito pelo próprio Render como opção de teste e prévia; confirmar cotas vigentes, saída para o TiDB, HTTPS e domínio |
| Ativos estáticos (opcional) | Cloudflare Pages | Proxy `/api` para manter a mesma origem |
| Banco | TiDB Cloud existente (`codeck-db`) | Cotas do plano, usuário de produção com permissões mínimas (DML + DDL de migração), lista de IPs |
| Executor | VM com Docker | Ver `docs/EXECUCAO.md` |
| E-mail | Provedor SMTP com domínio verificado | SPF/DKIM, cota gratuita |

Usuário de banco de produção: crie um usuário próprio do CodeCK com privilégios só no banco `codeck` (SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP para migrações) em vez do usuário raiz.

## Integrações externas (passo a passo)

### Login Google (OpenID Connect)

1. Google Cloud Console → **APIs e serviços → Tela de permissão OAuth**: tipo Externo, nome "CodeCK", e-mail de suporte, escopos `openid`, `email`, `profile` (não sensíveis). Adicione usuários de teste enquanto o app estiver em modo de teste.
2. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**.
3. **Origens JavaScript autorizadas**: `http://localhost:5173` e a origem pública (ex.: `https://codeck.exemplo.com`).
4. **URIs de redirecionamento autorizados** (exatos):
   - Local: `http://localhost:5173/api/auth/google/callback` (abra o app em `http://localhost:5173` e defina `CODECK_PUBLIC_URL=http://localhost:5173`)
   - Público: `https://<seu-dominio>/api/auth/google/callback`
5. Copie o ID e a chave secreta para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no ambiente. O botão "Entrar com Google" aparece sozinho quando as duas variáveis existem (`GET /api/auth/config`).
6. Teste mínimo: entrar com uma conta de teste; conferir em Perfil → Sessões a nova sessão e, em Administração → Usuários, a conta criada. A validação do ID token (assinatura, emissor, audiência, expiração e nonce) é feita no servidor e coberta por testes.

### Stripe Sandbox (comércio demonstrativo)

1. Dashboard Stripe em **modo de teste** (ou uma Sandbox) → **Desenvolvedores → Chaves de API**: copie a chave secreta `sk_test_...` para `STRIPE_SECRET_KEY`. Chaves `sk_live_` são ignoradas pelo código.
2. **Desenvolvedores → Webhooks → Adicionar endpoint**: URL `https://<seu-dominio>/api/demo/webhooks/stripe`; eventos `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed`, `payment_intent.payment_failed`, `charge.refunded`. Copie o segredo de assinatura `whsec_...` para `STRIPE_WEBHOOK_SECRET`.
3. Local: `stripe listen --forward-to localhost:8080/api/demo/webhooks/stripe` e use o `whsec_` exibido.
4. Teste mínimo (registre evidências: IDs dos eventos e prints do painel): pagamento aprovado com `4242 4242 4242 4242`; recusa com `4000 0000 0000 0002`; cancelamento voltando do checkout; reembolso pelo Painel demo; reenvio de um evento pelo Dashboard (deve responder `duplicate`).
5. Sem a chave, o sistema usa o gateway de teste local, que emite eventos no mesmo formato e passa pela mesma verificação de assinatura.

### E-mail transacional

`CODECK_MAIL_MODE=smtp` e as variáveis `SPRING_MAIL_*` do provedor aprovado (host, porta 587, usuário, senha, STARTTLS). Remetente em `CODECK_MAIL_FROM`, com domínio verificado (SPF e DKIM). Teste mínimo: cadastro recebe o link de verificação e "Esqueci minha senha" recebe o link de redefinição. Tokens são de uso único (24 h e 30 min) e nunca vão para os logs.

### Web Push

Gere as chaves VAPID uma vez (JDK, sem dependências):

```bash
cd backend && ./mvnw -q -DskipTests package && java -cp target/classes br.com.ck.codeck.notify.WebPushSenderKeys
```

Defina `CODECK_VAPID_PUBLIC_KEY`, `CODECK_VAPID_PRIVATE_KEY` e `CODECK_VAPID_SUBJECT` (mailto do responsável). Sem as chaves, os avisos continuam dentro do app.

## Logs

- Não registramos senhas, tokens, links de verificação, conteúdo de e-mail nem respostas de exercícios.
- Erros inesperados registram tipo e mensagem técnica; a resposta ao cliente é genérica (`{"error":"internal"}`).
- IDs de usuário aparecem apenas em auditoria (`audit_log`) para ações administrativas, publicação, papéis, reembolsos e exclusão de conta (com hash do id).
- Retenção sugerida no provedor: 14 a 30 dias.

## Backup e restauração

1. **Provedor**: o TiDB Cloud mantém backups automáticos conforme o plano; confirme a retenção no console.
2. **Cópia portátil** (testada contra TiDB 8.5):

```bash
python3 scripts/backup_db.py backup backups/codeck-AAAAMMDD.jsonl.gz
```

3. **Restauração verificável** em um banco novo (nunca sobrescreve):

```bash
python3 scripts/backup_db.py restore backups/codeck-AAAAMMDD.jsonl.gz codeck_restaurado
```

```bash
python3 scripts/backup_db.py verify backups/codeck-AAAAMMDD.jsonl.gz codeck_restaurado
```

O `verify` compara contagem e checksum de cada tabela. Depois de conferir, aponte `CODECK_DB_NAME` para o banco restaurado. A pasta `backups/` é ignorada pelo Git; guarde as cópias em armazenamento privado.

## Migrações

PostgreSQL (Neon, perfil `postgres`): as migrações ficam em `db/postgresql`, com `V1` (schema base, já com as colunas de `V2`) e `V3` (comércio demo). O `FlywayConfig` escolhe a pasta pelo banco conectado. Num banco carregado pela migração de dados (`migration/neon-postgres`), sem histórico do Flyway, a linha de base é a versão 3. Toda migração nova entra nas duas pastas com o mesmo número.

TiDB/MySQL e H2: Flyway com `V1` (schema base, preserva `lesson_progress` do protótipo), `V2` (colunas novas em `lesson_progress`, migração Java idempotente) e `V3` (comércio demo). Em banco existente sem histórico, a aplicação cria a tabela de histórico com DDL compatível com TiDB e aplica as migrações. Rollback: as colunas de `V2` podem ser removidas sem perda dos dados originais; tabelas novas podem ser descartadas. Valide migrações novas primeiro em um banco de teste (`codeck_ci` no CI ou uma cópia restaurada).

## Conteúdo

Publicação sem rebuild pela Administração ou `scripts/import-content.mjs`. A cada minuto cada instância confere a versão publicada no banco, então múltiplas instâncias convergem sozinhas.
