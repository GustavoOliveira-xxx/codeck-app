# Publicar o CodeCK e instalar no celular

Este guia leva a primeira versão para um endereço HTTPS público. O app abre no celular, inclusive em 4G, com o seu PC desligado, usando o TiDB Cloud que você já tem. Custo: zero. Nada aqui contrata serviço pago.

## O que você precisa fazer pessoalmente (cerca de 15 minutos)

Só o dono das contas pode fazer estes passos: eles exigem login nos seus serviços e as credenciais do banco, que nunca passam pelo chat nem pelo Git.

### 1. Fazer o backup do TiDB Cloud antes da primeira publicação

1. No GitHub, abra o repositório `GustavoOliveira-xxx/codeck-app` e vá em **Settings > Secrets and variables > Actions > New repository secret**. Crie estes segredos:
   - `CODECK_DB_HOST`, `CODECK_DB_USER`, `CODECK_DB_PASSWORD`, `CODECK_DB_NAME`: estão no console do TiDB Cloud, em **Connect**, com a opção General.
   - `BACKUP_PASSPHRASE`: uma frase longa só sua. O backup sobe cifrado com ela, porque o repositório é público. Guarde a frase.
   - `CODECK_TEST_PASSWORD`: uma senha qualquer para a conta de teste da verificação. Ela não precisa ser lembrada.
2. Dispare o backup. Edite o arquivo `ops/tidb-cloud-check.json` na branch `main` pelo próprio site do GitHub: troque a nota ou só salve o arquivo com `"etapa": "backup"`.
3. Em **Actions > TiDB Cloud: backup e persistência**, aguarde o verde. O arquivo `backup-tidb-cifrado` fica disponível por 30 dias.
   - Para abrir o backup: `gpg -d codeck-backup-....jsonl.gz.gpg > backup.jsonl.gz`.
   - Para testar a restauração num banco novo, que nunca sobrescreve o atual: `python3 scripts/backup_db.py restore backup.jsonl.gz codeck_restaurado`.

O TiDB Cloud também guarda backups automáticos do lado dele. Esta cópia é a sua, portátil.

### 2. Criar o serviço no Render (gratuito, sem cartão)

1. Entre em [render.com](https://render.com) com a sua conta do GitHub. Autorize o Render a ler o repositório `codeck-app`.
2. Clique em **New > Blueprint** e escolha o repositório. O Render lê o arquivo `render.yaml` e propõe o serviço `codeck` no plano **Free**, na branch `main`.
3. Ele pede os valores marcados como secretos. Preencha com os mesmos dados do TiDB Cloud: `CODECK_DB_HOST`, `CODECK_DB_NAME`, `CODECK_DB_USER` e `CODECK_DB_PASSWORD`. Os outros valores já vêm no blueprint, inclusive os segredos internos, que o Render gera sozinho.
4. Clique em **Apply** e espere o primeiro deploy. Ele constrói a imagem, o que leva alguns minutos, e roda as migrações.
   - As migrações só criam tabelas e colunas novas e preservam o progresso existente.
5. O endereço fica no topo da página do serviço, algo como `https://codeck-xxxx.onrender.com`. Abra no celular.

Se o TiDB Cloud tiver lista de IPs permitidos ativada, libere o acesso público (0.0.0.0/0, sempre com TLS) ou os IPs de saída do Render indicados na aba Connect do serviço. Sem isso, o deploy não conecta ao banco.

### 3. Rodar a verificação de persistência contra o endereço publicado

Edite de novo `ops/tidb-cloud-check.json` com:

```json
{ "etapa": "verificar", "api": "https://SEU-ENDERECO.onrender.com" }
```

O workflow faz, nesta ordem:

1. Um novo backup cifrado.
2. A contagem das tabelas, só com leitura.
3. Uma conta de teste (`codeck-teste-persistencia@example.com`) erra, acerta e conclui a aula de HTML pela API publicada.
4. Uma sessão nova confere XP, ofensiva e aula concluída, pela API e no banco.
5. A comparação das contagens: falha se qualquer tabela tiver perdido linhas.

Nenhuma etapa apaga ou recria dados.

### 4. Depois, quando quiser

- **E-mail (confirmação de conta e recuperação de senha):** crie uma conta num provedor SMTP gratuito, por exemplo Brevo ou o SMTP do seu domínio. No Render, defina `CODECK_MAIL_MODE=smtp`, as variáveis `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME` e `SPRING_MAIL_PASSWORD`, e troque `CODECK_REQUIRE_EMAIL_VERIFICATION` para `true`. Até lá, contas novas entram direto, sem confirmar o e-mail, e não há "esqueci a senha" por e-mail.
- **Login com Google:** siga [OPERACAO.md](OPERACAO.md#login-google-openid-connect) e acrescente `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no Render.
- **Executor de código:** o `render.yaml` cria um segundo serviço gratuito, `codeck-executor`, a partir de `executor/Dockerfile.render`. Ele roda Java, C, C++, C#, Python, JavaScript, TypeScript e SQL em processos isolados ([EXECUCAO.md](EXECUCAO.md#modo-processo-render-gratuito)), e o token entre ele e a API é gerado pelo próprio Render. Depois do primeiro deploy, confira o endereço no topo da página do `codeck-executor`. Se não for `https://codeck-executor.onrender.com`, troque `CODECK_EXECUTOR_URL` no serviço `codeck` pelo endereço certo. Abra `https://<endereço do executor>/health`: `"status":"UP"` e cada linguagem `true` indicam que está pronto. O campo `isolation` mostra `sandbox` quando a caixa isolada sem rede funcionou no Render, ou `process` quando ele caiu no modo reserva.
- **Domínio próprio:** no Render, em **Settings > Custom Domains**, configure um CNAME no seu provedor de DNS. O HTTPS é emitido automaticamente.

## Limites do plano gratuito do Render

- O serviço adormece depois de 15 minutos sem acesso. O primeiro acesso seguinte espera cerca de um minuto enquanto ele acorda. Com o app instalado, a tela abre do cache do aparelho e os dados chegam assim que o servidor responde.
- São 750 horas por mês por conta: o suficiente para um serviço ligado o mês inteiro. Sem cartão cadastrado, nada é cobrado. Se o limite acabar, o serviço pausa até o mês seguinte.
- Para manter o serviço sempre acordado, o plano pago mais simples custa a partir de 7 dólares por mês. Só contrate se decidir. Eu não contrato nada.

## Instalar no celular

O CodeCK é um app web instalável (PWA): abre em tela cheia, com ícone próprio, e funciona offline depois do primeiro acesso.

### Android (Chrome)

1. Abra o endereço do app no Chrome e entre na sua conta.
2. Toque no menu de três pontos e em **Instalar app** (ou **Adicionar à tela inicial**). Confirme.
3. O ícone do CodeCK aparece na tela inicial e o app abre sem a barra do navegador.

### iPhone (Safari)

1. Abra o endereço no **Safari**. No iPhone, a instalação só funciona pelo Safari.
2. Toque em **Compartilhar** (o quadrado com a seta) e depois em **Adicionar à Tela de Início**. Confirme o nome CodeCK.
3. Abra pelo ícone. No iOS, os lembretes por notificação exigem iOS 16.4 ou mais novo e o app instalado na Tela de Início.

### PC

No Chrome ou no Edge, use o ícone de instalar na barra de endereço. Você continua de onde parou em qualquer aparelho com a mesma conta.

## O que funciona offline

Depois de abrir o app uma vez com internet e entrar na conta:

- **Funciona sem rede:**
  - Abrir o app pelo ícone, inclusive em modo avião.
  - As aulas em andamento, a próxima aula recomendada e as revisões do dia, que ficam guardadas no aparelho por conta.
  - Responder os exercícios dessas aulas: a correção acontece no aparelho, com o aviso "Corrigido offline. Será confirmado ao sincronizar".
  - Pedir dicas e ver as explicações.
- **Ao voltar a rede:** as tentativas sincronizam sozinhas. O servidor confirma a correção, soma o XP e atualiza a ofensiva no dia em que você estudou, mesmo que a sincronização aconteça depois. Repetir a sincronização não duplica nada.
- **Precisa de internet:**
  - Entrar na conta pela primeira vez.
  - Abrir aulas que ainda não estão no aparelho.
  - Exercícios de programa corrigidos no servidor.
  - Diagnóstico, certificados, loja demo e administração.

Ao sair da conta, os dados guardados no aparelho são apagados.

## Como eu testei antes de entregar

| Teste | Onde | Resultado |
|---|---|---|
| `backend ./mvnw verify` | H2 | 46 testes, inclusive a hospedagem (raiz do app, cadastro sem confirmação, caixa de saída fechada) |
| `e2e/run.mjs` | API + TiDB local + executor + Vite | 22 de 22 cenários |
| `e2e/devices.mjs` | produção simulada (perfil prod, app servido pela API, TiDB local) | cadastro, login no celular com a mesma conta, retomada no exercício 3 de 5, conclusão, XP, ofensiva e estudo offline sincronizado e visto no PC |
| `e2e/pwa.mjs` | produção simulada | Service Worker, manifesto instalável, recarga offline e aula guardada abrindo sem rede |
| Imagem `Dockerfile` | contêiner com as mesmas variáveis do `render.yaml`, limitado a 512 MB | sobe em 6 s usando cerca de 190 MB; `devices.mjs` e `pwa.mjs` passam contra ela; `/api/dev/outbox` responde 404 |
| `e2e/a11y.mjs` | Vite | axe sem problemas sérios ou críticos |
| `scripts/tidb_cloud_check.py` | TiDB local | contagem, estudo da conta de teste, verificação após reiniciar a API e comparação sem perda |

O teste contra o TiDB Cloud real e contra o endereço publicado depende dos passos 1 a 3, que só você pode liberar.
