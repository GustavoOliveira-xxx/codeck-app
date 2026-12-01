# Migração do CodeCK: TiDB/MySQL para Neon PostgreSQL

Arquivos para levar o banco do CodeCK do TiDB Cloud para o Neon sem perder progresso. A origem só é lida. No destino, cada carga é uma única transação: se qualquer conferência falhar, nada fica gravado.

Nada aqui altera o Render. A aplicação passa a usar o Neon só quando alguém trocar a configuração do serviço (passo 7 e "O que mudar no Render na troca").

## O que tem nesta pasta

| Arquivo | Para que serve |
|---|---|
| `01_estrutura_postgres.sql` | Cria as 33 tabelas do CodeCK no PostgreSQL, equivalentes às migrações V1, V2 e V3. |
| `migrar_tidb_para_neon.py` | Backup do TiDB, conferência prévia, cópia para o Neon e verificação linha a linha. |
| `03_conferencia_postgres.sql` | Consultas de conferência no Neon (contagens, vínculos, duplicatas, cursos, progresso por conta, ofensiva, aulas recuperadas). |
| `03_conferencia_tidb.sql` | As mesmas consultas na origem, para comparar lado a lado. |
| `requirements.txt` | `pymysql` e `psycopg` nas versões testadas. |

## O que é preservado

- **IDs**: todas as chaves são texto (UUIDs e IDs do conteúdo) e são copiadas como estão. A origem não usa `AUTO_INCREMENT`, então não há sequências para criar nem ajustar.
- **Contas**: `users` inteira, inclusive `password_hash` (bcrypt) sem alteração. As senhas continuam funcionando.
- **Cursos publicados**: `content_items` e todas as `content_versions`, com o documento e o checksum.
- **Estudo**: tentativas (`attempts`, com `client_event_id`), diagnóstico (`diagnostic_states`), aulas (`lesson_progress`, inclusive as quatro recuperadas do backup), XP (`xp_events`), ofensiva (`activity_days`), conquistas, domínio, revisões, preferências e perfis.
- **Unicidade**: as mesmas chaves primárias e `UNIQUE` da origem. Tentativas, XP e ofensiva continuam idempotentes.
- **Datas**: `DATETIME(3)` vira `TIMESTAMPTZ(3)`. O app grava instantes UTC, e o script marca cada valor como UTC, com os milissegundos.
- **Booleanos**: `TINYINT(1)` vira `BOOLEAN`. Qualquer valor diferente de 0 ou 1 interrompe a cópia.
- **JSON**: as colunas `*_json` continuam `TEXT`, como o app lê e grava hoje.

Fica de fora, de propósito: `flyway_schema_history`. Ela vai para o backup, mas não para o Neon. Veja "Notas para a adaptação do app".

## Pré-requisitos

- Python 3.10 ou mais novo: `pip install -r migration/neon-postgres/requirements.txt`
- `psql` para aplicar a estrutura e rodar as conferências manuais.
- Uma **conta de leitura** no TiDB Cloud, só com `SELECT` no banco do CodeCK. No TiDB Cloud Serverless, o nome do usuário leva o prefixo do cluster. Quem administra o banco cria a conta pelo console (SQL Editor), com uma senha gerada na hora:

  ```sql
  CREATE USER '<prefixo>.codeck_leitura' IDENTIFIED BY '<senha gerada, nunca no Git>';
  GRANT SELECT ON <banco>.* TO '<prefixo>.codeck_leitura';
  ```

- Um banco vazio no Neon e a URL do **endpoint direto** (sem `-pooler`), com TLS verificado.

### Variáveis de ambiente

As credenciais entram só por variáveis. Defina-as no terminal, no cofre do CI ou num arquivo fora do repositório. O `.gitignore` já ignora `.env`.

```bash
export TIDB_HOST=gateway01.sa-east-1.prod.aws.tidbcloud.com
export TIDB_PORT=4000
export TIDB_USER='<prefixo>.codeck_leitura'
export TIDB_DATABASE='<banco do CodeCK>'
read -rs -p "Senha do TiDB: " TIDB_PASSWORD; export TIDB_PASSWORD; echo
read -rs -p "URL do Neon: " NEON_DATABASE_URL; export NEON_DATABASE_URL; echo
```

- `NEON_DATABASE_URL` no formato `postgresql://usuario:senha@ep-xxxx.<regiao>.aws.neon.tech/neondb?sslmode=verify-full&sslrootcert=system`. Sem `sslmode`, o script usa `verify-full`. Ele recusa `disable`, `allow` e `prefer`.
- `TIDB_SSL_CA` é opcional. O padrão é `infrastructure/certificates/isrgrootx1.pem`, com verificação do certificado e do nome do host.
- O script se recusa a seguir sem TLS. As variáveis `TIDB_SSL=desligado` e `NEON_SEM_TLS_LOCAL=1` só valem para bancos em `localhost`, no ensaio local.

## Ordem de execução

Rode os comandos a partir da raiz do repositório. Guarde backups e relatórios em `backups/`, que o Git ignora.

### 1. Estrutura no Neon (uma vez, num banco vazio)

```bash
psql "$NEON_DATABASE_URL" -v ON_ERROR_STOP=1 -f migration/neon-postgres/01_estrutura_postgres.sql
```

### 2. Conferência prévia (só leitura nos dois lados)

```bash
python3 migration/neon-postgres/migrar_tidb_para_neon.py conferir-antes
```

Confere o TLS, mostra os privilégios da conta do TiDB e avisa se ela puder gravar. Também compara tabelas e colunas e converte todas as linhas sem gravar. Para em qualquer tabela ou coluna da origem sem destino, data zerada, texto com caractere nulo, texto maior que o limite ou booleano fora de 0 e 1.

### 3. Backup do TiDB

```bash
python3 migration/neon-postgres/migrar_tidb_para_neon.py backup backups/codeck-tidb-ensaio-$(date -u +%Y%m%d-%H%M).jsonl.gz
```

- Lê todas as tabelas num **snapshot consistente** (`START TRANSACTION WITH CONSISTENT SNAPSHOT`), inclusive `flyway_schema_history`.
- Usa o formato de `scripts/backup_db.py`. O script relê o arquivo e confere a contagem e o checksum de cada tabela. Nunca sobrescreve um arquivo existente.
- **Restaurável no TiDB/MySQL**, sempre num banco novo, que nunca sobrescreve o atual. A conta precisa poder criar bancos, então use uma conta administrativa ou um MySQL/TiDB local:

  ```bash
  python3 scripts/backup_db.py restore <arquivo> codeck_restaurado
  ```

  ```bash
  python3 scripts/backup_db.py verify <arquivo> codeck_restaurado
  ```

- **Carregável no Neon** com `copiar --origem-backup` (passo 4).
- O arquivo contém dados reais, inclusive hashes de senha. Cifre-o e guarde-o fora do GitHub:

  ```bash
  gpg --symmetric --cipher-algo AES256 <arquivo>
  ```

### 4. Ensaio: carga no Neon a partir do backup

```bash
python3 migration/neon-postgres/migrar_tidb_para_neon.py copiar \
  --origem-backup backups/codeck-tidb-ensaio-AAAAMMDD-HHMM.jsonl.gz \
  --aulas <aula1>,<aula2>,<aula3>,<aula4> --email <e-mail da conta> \
  --relatorio backups/relatorio-ensaio.json
```

Numa única transação, o script:

1. Copia as 33 tabelas com `COPY`.
2. Compara cada linha pela chave primária: o que falta, o que sobra, o que diverge e um SHA-256 por tabela.
3. Confere 30 vínculos entre registros, como conta e learner, progresso e learner, tentativa e versão do curso, e curso publicado e versão.
4. Confere os cursos publicados.
5. Confere o progresso por conta: aulas concluídas e em andamento, tentativas, XP, dias ativos, ofensiva, conquistas, diagnóstico, preferências e o resumo do hash de senha.
6. Confere as aulas informadas em `--aulas`.

Só confirma a transação se tudo bater. Se o destino já tiver dados, o script para. Para repetir o ensaio, use `--substituir`.

**Como achar as quatro aulas recuperadas.** Rode `copiar` ou `verificar` sem `--aulas`, ou o bloco 8 de `03_conferencia_tidb.sql`. Eles listam as aulas concluídas que não têm nenhuma tentativa registrada, que é como fica um progresso restaurado de backup. Confirme os quatro IDs e repita com `--aulas` e `--email`.

### 5. Conferências manuais (opcional)

```bash
psql "$NEON_DATABASE_URL" -v email="'aluno@exemplo.com'" -f migration/neon-postgres/03_conferencia_postgres.sql
```

Rode `03_conferencia_tidb.sql` na origem com o mesmo e-mail, trocando o valor de `@email` numa cópia local do arquivo, e compare bloco a bloco. Booleanos aparecem como `t/f` no PostgreSQL e `1/0` no TiDB.

### 6. Verificação a qualquer momento (sem gravar nada)

```bash
python3 migration/neon-postgres/migrar_tidb_para_neon.py verificar --aulas <a1>,<a2>,<a3>,<a4> --email <e-mail>
```

Compara o TiDB ao vivo com o Neon. Depois do ensaio, as diferenças são esperadas se os alunos continuaram estudando no TiDB. O script lista quais registros mudaram. Saída 0 significa idênticos, 1 significa diferenças e 2 significa erro.

### 7. Troca final (depois, junto com a mudança no Render)

1. **Pare as gravações no TiDB.** Suspenda o serviço no Render ou ative um modo de manutenção, para que nenhum aluno grave durante a troca.
2. Faça o backup final (passo 3, com outro nome de arquivo).
3. Recarregue o Neon a partir dele. Isso inclui tudo o que os alunos fizeram depois do ensaio:

   ```bash
   python3 migration/neon-postgres/migrar_tidb_para_neon.py copiar --substituir \
     --origem-backup backups/codeck-tidb-final-AAAAMMDD-HHMM.jsonl.gz \
     --aulas <a1>,<a2>,<a3>,<a4> --email <e-mail> --relatorio backups/relatorio-final.json
   ```

   `--substituir` esvazia as tabelas do CodeCK no Neon **dentro da mesma transação**. Se algo falhar, o Neon volta exatamente ao estado anterior.
4. Rode `verificar` contra o TiDB ao vivo, ainda parado. **Tem de dar zero diferenças.**
5. Só então aponte o app para o Neon e volte a abrir o acesso.

### Reversão

O TiDB e os backups ficam intactos: nenhum comando aqui grava na origem. Antes de qualquer gravação no Neon, voltar é só apontar o app de novo para o TiDB.

Se o Neon já tiver recebido respostas novas, essas linhas precisam voltar para o TiDB antes da volta. Isso vale para tentativas, XP, dias de atividade, progresso, conquistas e preferências. **Este pacote não inclui a cópia reversa.** Ela precisa ser preparada antes da troca final se a reversão com dados novos for um requisito.

## O que eu testei

Ensaio completo em ambiente isolado, sem nenhum dado real:

- **Origem**: TiDB v8.5.1, a mesma versão do CI. O esquema foi criado pelo próprio Flyway do CodeCK, e os dados foram gerados pela API. Duas contas estudaram a aula de HTML, com tentativas erradas e certas, XP, ofensiva, conquistas, domínio e revisões. Também houve diagnóstico com três respostas, preferências e nome com acento e emoji.
- **Casos difíceis inseridos à mão**: quatro aulas "recuperadas" (concluídas, `completed_via = legacy`, sem tentativas), uma aula em andamento com horário na virada do dia (`23:59:59.999` e `00:00:00.001`), um learner anônimo e um texto com aspas, barra invertida, quebra de linha, tabulação, acento, emoji e `\N`.
- **Destino**: PostgreSQL 16 local. O Neon usa PostgreSQL 16 ou 17.

| Teste | Resultado |
|---|---|
| `conferir-antes` com uma conta só com `SELECT` | Privilégios mostrados; todas as linhas convertíveis |
| `backup` | 34 tabelas no snapshot consistente; recusou sobrescrever o arquivo |
| Restauração do backup com `scripts/backup_db.py restore` e `verify` | Todas as tabelas iguais |
| `copiar --origem-backup` com as 4 aulas | 33 tabelas idênticas, 30 vínculos OK, 13 cursos OK, contas OK, 4 aulas OK |
| Aluno estuda depois do ensaio e `verificar` roda | Acusou a nova tentativa e os 7 registros alterados por ela; saída 1 |
| `copiar` com o destino cheio, sem `--substituir` | Recusou; saída 2 |
| `copiar --substituir` direto do TiDB ao vivo e depois `verificar` | Zero diferenças; relatório gerado |
| Texto com caractere nulo no meio da carga, depois do `TRUNCATE` | Parou com a tabela e a coluna; o destino ficou intacto |
| Coluna desconhecida na origem | `conferir-antes` recusou antes de gravar |
| `03_conferencia_postgres.sql` e `03_conferencia_tidb.sql` | Mesmos valores nos dois bancos |

## O app no PostgreSQL

O backend já roda no PostgreSQL com o perfil `postgres`, sem perder a compatibilidade com o TiDB e o H2:

- **Driver e conexão.** `org.postgresql:postgresql` com `sslmode=verify-full`, validando pelo truststore do Java, que confia na CA do Neon. As funções de data rodam com a sessão em UTC. O pool é pequeno e não tem keepalive, para o Neon gratuito poder suspender.
- **Migrações.** As migrações do PostgreSQL ficam em `backend/src/main/resources/db/postgresql`: V1 e V3, iguais a `01_estrutura_postgres.sql`, e o `PostgresSchemaParityTest` confere. O `FlywayConfig` escolhe a pasta pelo banco conectado.
  - Num Neon carregado por estes scripts (tabelas presentes, sem histórico do Flyway), ele marca a linha de base na versão 3 e não recria nada.
  - Num Neon vazio, cria tudo sozinho.
- **Duplicatas.** As 13 gravações que capturam chave duplicada rodam num savepoint quando há transação (`Savepoints.isolate`). No PostgreSQL, sem isso, um reenvio simultâneo da mesma resposta ou um webhook repetido abortava a transação inteira.
- **Ordenação.** As aulas em andamento sem `updated_at` (linhas antigas) continuam no fim da lista, como no TiDB.

### Se o Flyway criar a estrutura antes da cópia

Funciona também. A V3 já semeia os produtos demo, e a primeira partida publica os cursos, então o destino não está vazio. Nesse caso, use `copiar --substituir`: ele esvazia só as tabelas do CodeCK e mantém o histórico do Flyway.

### O que mudar no Render na troca (passo 7)

No serviço `codeck` (Environment), com as gravações paradas e o `verificar` dando zero diferenças:

| Variável | Valor |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `postgres,prod` |
| `CODECK_DB_HOST` | endpoint direto do Neon (`ep-....aws.neon.tech`, sem `-pooler`) |
| `CODECK_DB_PORT` | `5432` |
| `CODECK_DB_NAME`, `CODECK_DB_USER`, `CODECK_DB_PASSWORD` | dados do Neon, só no cofre do Render |

Para voltar ao TiDB antes de o Neon receber respostas novas, restaure os quatro valores antigos e `tidb,prod`. O `render.yaml` continua com o TiDB de propósito. Se ele fosse trocado antes da carga dos dados, o deploy automático apontaria o app para um banco vazio.

### Como foi testado

| Teste | Resultado |
|---|---|
| `./mvnw verify` (H2) | 50 testes passaram |
| Mesma suíte contra PostgreSQL 16 real | 49 passaram (o teste do protótipo legado é só para o H2) |
| Mesma suíte contra TiDB 8.5.1 | 49 passaram |
| Teste da duplicata em transação, com o savepoint desligado | Falha no PostgreSQL com "current transaction is aborted"; com a correção, passa |
| App com `postgres` sobre um banco carregado por `copiar` | Linha de base 3. Login com hash migrado, painel, diagnóstico retomado, novas respostas gravadas, reenvio sem XP duplicado |
| TLS `verify-full` | Conecta com certificado válido (TLS 1.3); recusa nome fora do certificado e CA fora do truststore |
| e2e (`frontend/e2e/run.mjs`) com a API no PostgreSQL | 21 de 22 cenários, idêntico ao H2. A única falha é o Laboratório com Python, que precisa do executor, ausente também em produção |

## Segurança

- Nenhuma senha ou URL com senha fica nos arquivos. Tudo vem de variáveis de ambiente.
- Backups e relatórios contêm dados reais, como hashes de senha, IDs e e-mails mascarados. Ficam em `backups/`, que o Git ignora. O `.gitignore` também ignora `*.jsonl.gz`, `*.jsonl.gz.gpg` e `relatorio-*.json` em qualquer pasta.
- As saídas do script mascaram os e-mails (`al***@dominio`) e mostram só um resumo do hash de senha, nunca o hash.
