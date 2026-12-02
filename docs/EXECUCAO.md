# Execução de código no CodeCK

## Correção por IA

No site publicado (Render gratuito) não há executor. Com `GEMINI_API_KEY` definida, a API corrige os exercícios `code` com o Gemini (`study/AiCodeReviewer`), pela interface compatível com OpenAI (`https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`):

- A API envia o enunciado, o código e as entradas dos casos de teste. O modelo devolve se o código compila, a saída prevista para cada entrada e um comentário curto em português e inglês.
- Quem decide certo ou errado é a API: compara cada saída prevista com o gabarito, como faz com o executor. Soluções diferentes da esperada são aceitas quando produzem a saída certa.
- O código do aluno vai como dado; as instruções mandam ignorar comentários que tentem mudar a correção (testado com uma tentativa de trapaça).
- Modelos em ordem de tentativa: `CODECK_AI_MODELS` (padrão `gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-flash-lite-latest`). Se todos falharem, a resposta é `EXEC_UNAVAILABLE` e o aluno recebe a atividade equivalente.
- A resposta leva `reviewer: "ai"`; a tela mostra o selo "Corrigido por IA" e chama a saída de "Saída prevista".
- No Laboratório, sem executor, a IA prevê a saída (`status: PREDICTED`).
- Limites: 20 correções por minuto por aluno (`codeck.executor.rate-per-minute`) e a cota gratuita do Gemini. No plano gratuito, o Google pode usar o conteúdo enviado (apenas o código e o enunciado) para melhorar os produtos dele.
- A IA prevê, não executa. Em casos de borda (arredondamento, estouro de inteiro) pode errar; o executor continua disponível para quem hospedar um.

Quando `GEMINI_API_KEY` está vazia, a correção usa o executor descrito abaixo.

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
- Hospedagens gratuitas de contêiner (ex.: Render free) **não** oferecem Docker aninhado. Nelas o executor roda no modo processo, descrito abaixo.

## Modo processo (sem Docker)

Ativado com `CODECK_EXECUTOR_ISOLATION=process`. A imagem `executor/Dockerfile.render` (Ubuntu 24.04) traz JDK 21, gcc/g++ 13, Python 3.12, Node 22, .NET 8 (Roslyn `csc` direto, como na imagem de C#), bubblewrap e tini. Para usar, crie um serviço com essa imagem e aponte `CODECK_EXECUTOR_URL` e `CODECK_EXECUTOR_TOKEN` da API para ele. O site publicado hoje não usa: corrige pela IA.

Cada execução tem estas camadas:

| Camada | Como |
|---|---|
| Caixa isolada | bubblewrap com `--unshare-all`: sem rede (só loopback), sem ver outros processos, raiz montada só com `/usr`, `/bin`, `/lib`, `/etc` e `/opt` somente leitura, código em `/work` somente leitura e `/tmp` próprio da execução |
| Usuário | `setpriv` para `65534` (nobody), sem capacidades e com `no-new-privs`; ambiente limpo (sem token nem variáveis do executor) |
| Limites | `prlimit`: 64 processos, arquivos de até 32 MB, 256 descritores, sem core dump; memória de 256 MB para C, C++ e Python; heap limitado em Java (128 MB), Node (96 MB) e .NET (128 MB) |
| Tempo | o mesmo da tabela por linguagem, com `timeout`; limite total três vezes maior que no Docker por causa da CPU fraca do plano gratuito |
| Limpeza | cada execução roda num grupo de processos próprio, encerrado por inteiro no fim; o `tini` recolhe os processos encerrados |

Na inicialização o executor testa se o bubblewrap funciona. Se a plataforma não permitir a caixa isolada, ele continua no modo reserva: usuário sem privilégios, ambiente limpo e os mesmos limites, mas **com rede**. O `/health` informa o modo em `isolation` (`sandbox` ou `process`) e a rede em `limits.network`. Para testar o modo reserva localmente: `CODECK_EXECUTOR_SANDBOX=off`.

A correção manda todos os testes de um exercício numa chamada só (`batch`, entradas separadas por `U+001E`): o executor compila uma vez, roda cada entrada e para na primeira que falhar. No plano gratuito o serviço dorme depois de 15 minutos sem uso; a API acorda o executor quando o estudante abre uma aula com exercício de código e espera até 150 s pela resposta, e o app avisa quando a primeira execução demora.
