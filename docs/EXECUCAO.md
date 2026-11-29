# Execução de código no CodeCK

A API nunca executa código de estudante. Há dois caminhos:

1. **Runtimes controlados no navegador** (Laboratório): JavaScript em Web Worker descartável com tempo limite de 3 s; SQL com sql.js (SQLite em WebAssembly); HTML/CSS em `iframe` com `sandbox` vazio (sem scripts, sem mesma origem). Funcionam offline depois do primeiro carregamento.
2. **Executor isolado** (`executor/`): processo separado da API, sem acesso ao banco nem a credenciais da aplicação. Cada execução cria um contêiner Docker descartável. É usado na correção dos exercícios `code` e no Laboratório para as linguagens compiladas.

## Matriz por linguagem (verificada em 29/11/2026)

| Linguagem | Laboratório | Exercícios `code` | Imagem / comando | Tempo do programa | Resultado verificado |
|---|---|---|---|---|---|
| Java 21 | Executor | Executor | `eclipse-temurin:21-jdk-alpine`, `javac` + `java -Xmx128m` | 5 s | OK, COMPILE_ERROR com mensagem do `javac` |
| C (C17) | Executor | Executor | `gcc:14`, `gcc -std=c17 -O1 -Wall` | 3 s | OK, TIMEOUT em laço infinito |
| C++ (C++20) | Executor | Executor | `gcc:14`, `g++ -std=c++20 -O1 -Wall` | 3 s | OK, TIMEOUT |
| C# 12 / .NET 8 | Executor | Executor | `codeck-exec-csharp:1` (Roslyn `csc` direto, top-level statements e usings implícitos) | 5 s | OK |
| Python 3.12 | Executor | Executor | `python:3.12-alpine`, `python3 -I -B` | 5 s | OK, rede bloqueada (RUNTIME_ERROR), disco somente leitura |
| JavaScript | Navegador (Worker) | Executor | `node:22-alpine` | 5 s | OK, OUTPUT_LIMIT |
| TypeScript | Executor | Executor | `node --experimental-strip-types` (remove tipos, **não verifica tipos**) | 5 s | OK; erros de tipo são ensinados com exercícios `debug` |
| SQL (SQLite) | Navegador (sql.js) | Executor | `python:3.12-alpine` + `sqlite3` em memória, saída `col|col` | 5 s | OK, transações e literais com `;` |
| HTML/CSS | Navegador (iframe sandbox) | Não se aplica | | | Prévia sem scripts |

## Limites de cada execução

| Limite | Valor |
|---|---|
| Rede | `--network none` |
| Sistema de arquivos | raiz somente leitura, código montado somente leitura em `/work`, `/tmp` em memória de 128 MB |
| Usuário | `65534:65534` (nobody), `--cap-drop ALL`, `no-new-privileges` |
| Memória | 256 MB sem swap |
| CPU | 1 núcleo |
| Processos | 64 (`--pids-limit`) |
| Tempo | por linguagem (tabela acima) + limite total de 15 a 40 s incluindo compilação |
| Saída | 64 KB (stdout e stderr) |
| Entrada | código até 20.000 caracteres, stdin até 10.000 |
| Concorrência | 2 execuções simultâneas por executor; fila de até 8; acima disso 429 |
| Frequência | 20 execuções por minuto por estudante (API) |

Status devolvidos: `OK`, `COMPILE_ERROR`, `RUNTIME_ERROR`, `TIMEOUT`, `OUTPUT_LIMIT`, `REJECTED` (restrição de tamanho ou limite), `UNAVAILABLE`. Na correção, `UNAVAILABLE` e `REJECTED` não contam como erro do estudante: a API devolve a **atividade alternativa** do exercício, que também cumpre o requisito da aula. Offline, o cliente usa a alternativa direto.

Testes automatizados do isolamento: `cd executor && CODECK_EXECUTOR_IT=1 ./mvnw verify` (rede, disco, tempo, memória, fork bomb, erro de compilação).

## Publicação do executor

- Requer um daemon Docker **dedicado** (VM própria ou host separado). Nunca monte o socket Docker do host da API. O `docker-compose.yml` monta o socket apenas para desenvolvimento local.
- Antes do primeiro uso: `docker pull` das imagens da tabela e `docker build -t codeck-exec-csharp:1 executor/images/csharp`.
- Configure `CODECK_EXECUTOR_TOKEN` igual na API e no executor; exponha a porta 8090 só para a API (rede privada).
- Hospedagens gratuitas de contêiner (ex.: Render free) **não** oferecem Docker aninhado; o executor precisa de uma VM. Alternativas a avaliar com custo: VM pequena (Oracle Cloud Free Tier, Fly.io Machines, uma VPS) ou serviço remoto de execução (Judge0 auto-hospedado). Enquanto não houver executor público, o app funciona com as atividades alternativas e com os runtimes do navegador.
