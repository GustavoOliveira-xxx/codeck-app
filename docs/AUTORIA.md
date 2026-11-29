# Guia de autoria de conteúdo do CodeCK

Este guia define o contrato JSON usado para importar cursos, o diagnóstico e as trilhas. O mesmo contrato é usado pelo carregamento inicial do backend (`content/`), pela importação na área de administração (`POST /api/admin/content/import`) e pelo script `scripts/import-content.mjs`.

Fluxo obrigatório: **rascunho → validação → prévia → publicação**. Conteúdo publicado não depende de novo build do app.

## Regras gerais

- Arquivos UTF-8, um curso por arquivo em `content/courses/<id>.json`.
- IDs: letras minúsculas, números e hífen (`^[a-z0-9][a-z0-9-]*$`), únicos no curso inteiro (módulos, unidades, aulas, exercícios, variantes, competências, projetos) e prefixados pelo ID do curso (`java-...`), exceto IDs de nível. Assim os IDs também são únicos entre cursos. Exercícios e aulas têm ID **estável**: mantenha o ID quando a atividade continua equivalente; crie outro ID quando o significado mudar.
- `version` é um inteiro. Aumente a cada publicação de mudança. Versões publicadas são imutáveis; tentativas antigas continuam corrigidas pela versão em que foram feitas.
- Idiomas suportados: `pt-BR` e `en`.
- **Texto localizado**: objeto `{"pt-BR": "...", "en": "..."}`. Todo idioma listado em `languages` do módulo precisa estar presente em todos os textos localizados daquele módulo (aulas, exercícios, variantes).
- **Texto neutro**: onde o contrato aceita "Texto", pode ser um texto localizado **ou** uma string simples, que vale para todos os idiomas (use para código, identificadores e saídas).
- Texto corrido (`body`, `explanation`, `prompt` etc.) aceita markdown leve: parágrafos separados por linha em branco, `- ` para listas, `` `código` `` e `**negrito**`.
- Código em `code`, `starter` e `items[].text` é sempre string simples. Use `\n` para quebras de linha.

## Curso

```json
{
  "schemaVersion": 1,
  "id": "java",
  "version": 1,
  "languages": ["pt-BR", "en"],
  "title": {"pt-BR": "Java", "en": "Java"},
  "description": {"pt-BR": "...", "en": "..."},
  "completeness": "complete",
  "standard": {"pt-BR": "Java 21 (LTS)", "en": "Java 21 (LTS)"},
  "versionCheck": {"command": "java --version", "notes": {"pt-BR": "...", "en": "..."}},
  "objectives": [{"pt-BR": "...", "en": "..."}],
  "prerequisites": [{"pt-BR": "...", "en": "..."}],
  "changelog": {"pt-BR": "...", "en": "..."},
  "levels": [{"id": "fundamentos", "title": {"pt-BR": "Fundamentos", "en": "Fundamentals"}}],
  "competencies": [{"id": "java-variaveis", "title": {"pt-BR": "Variáveis e tipos", "en": "Variables and types"}}],
  "modules": [ ],
  "finalAssessment": { },
  "projects": [ ]
}
```

| Campo | Regra |
|---|---|
| `completeness` | `complete` (curso completo, emite certificado; exige `finalAssessment`) ou `expanding` (em expansão) |
| `standard` | Versão ou padrão da tecnologia usado nas aulas |
| `versionCheck` | Comando para o estudante identificar a versão local e incompatibilidades relevantes. Opcional para tecnologias sem versão local (ex.: HTML) |
| `levels` | Níveis de conteúdo, do fundamental ao domínio. Cada módulo referencia um nível |
| `competencies` | Competências avaliadas. Cada exercício referencia uma |
| `projects` | Projetos com missões incrementais: `{"id","title","description","missions": ["<id de aula kind=mission>", ...]}` |

## Módulo e unidade

```json
{
  "id": "java-m1",
  "level": "fundamentos",
  "title": {"pt-BR": "Sintaxe e lógica", "en": "Syntax and logic"},
  "summary": {"pt-BR": "...", "en": "..."},
  "languages": ["pt-BR", "en"],
  "status": "available",
  "units": [
    {"id": "java-m1-u1", "title": {"pt-BR": "...", "en": "..."}, "lessons": [ ]}
  ],
  "challenge": { }
}
```

- `status`: `available` (publicado e utilizável) ou `expanding` (aparece como "em expansão", sem aulas obrigatórias; pode ter `units: []`).
- `languages`: idiomas em que o módulo está realmente disponível. Precisa ser subconjunto de `languages` do curso.
- `challenge` (opcional): aula `kind: "challenge"`. Aprovação (nota ≥ `passScore`) libera o módulo inteiro como avanço por domínio.

## Aula

```json
{
  "id": "java-variaveis",
  "kind": "lesson",
  "title": {"pt-BR": "...", "en": "..."},
  "objective": {"pt-BR": "...", "en": "..."},
  "minutes": 5,
  "competencies": ["java-variaveis"],
  "content": [
    {"type": "text", "body": {"pt-BR": "...", "en": "..."}},
    {"type": "analogy", "body": {"pt-BR": "...", "en": "..."}},
    {"type": "code", "language": "java", "code": "int idade = 30;", "caption": {"pt-BR": "...", "en": "..."}},
    {"type": "flowchart", "caption": {...}, "nodes": [...], "edges": [...]},
    {"type": "tip", "body": {...}},
    {"type": "alternative", "body": {...}}
  ],
  "exercises": [ ],
  "passScore": 0.7
}
```

- `kind`: `lesson` (microaula), `mission` (missão de projeto), `challenge` (desafio de unidade), `final` (avaliação final).
- `minutes`: estimativa de 3 a 15.
- `content`: explicação curta. Tipos: `text`, `analogy` (analogia simples), `code` (exemplo; `caption` opcional), `flowchart`, `tip` (boa prática), `alternative` (explicação alternativa, exibida sob demanda).
- `passScore`: só para `challenge` e `final` (padrão 0.7). Nessas aulas a nota é a fração de exercícios obrigatórios corretos na primeira resposta da sessão.
- Uma aula comum é concluída quando todos os exercícios com `required: true` tiverem uma resposta correta.

### Fluxograma (bloco de conteúdo e exercício)

```json
"nodes": [
  {"id": "n1", "kind": "start", "label": {"pt-BR": "Início", "en": "Start"}},
  {"id": "n2", "kind": "decision", "label": "idade >= 18?"},
  {"id": "n3", "kind": "process", "label": {"pt-BR": "Pode votar", "en": "Can vote"}},
  {"id": "n4", "kind": "end", "label": {"pt-BR": "Fim", "en": "End"}}
],
"edges": [
  {"from": "n1", "to": "n2"},
  {"from": "n2", "to": "n3", "label": {"pt-BR": "sim", "en": "yes"}},
  {"from": "n2", "to": "n4", "label": {"pt-BR": "não", "en": "no"}},
  {"from": "n3", "to": "n4"}
]
```

`kind`: `start`, `end`, `process`, `decision`, `io`. Nós são exibidos na ordem do array.

## Exercícios

Campos comuns:

| Campo | Regra |
|---|---|
| `id` | Estável e único |
| `type` | Um dos tipos abaixo |
| `difficulty` | 1 (fácil), 2 (médio), 3 (difícil). Ordene os exercícios da aula do mais fácil ao mais difícil |
| `competency` | ID de competência do curso |
| `required` | Padrão `true` |
| `prompt` | Texto localizado (enunciado) |
| `code` / `language` | Opcional: trecho exibido com o enunciado |
| `hint` | Opcional: dica localizada (uso é registrado como sinal de autonomia, sem penalidade) |
| `explanation` | Obrigatório: explicação do raciocínio, exibida após o envio |
| `variants` | Opcional: questões **equivalentes** (mesma competência, outro enunciado ou dados) usadas na revisão do fim da sessão e no modo Revisar. Cada variante é um exercício completo com ID próprio (sugestão: `<id>-v1`). Variantes não têm `variants` |

### `multiple_choice`

```json
{"type": "multiple_choice",
 "options": [{"id": "a", "text": "int", "feedback": {"pt-BR": "...", "en": "..."}}, {"id": "b", "text": {"pt-BR": "...", "en": "..."}}],
 "answer": "a"}
```
2 a 5 opções, `feedback` por opção opcional, mas recomendado nas alternativas erradas.

### `true_false`
`"answer": true` ou `false`.

### `fill_blank`
O `code` (ou o `prompt`) contém uma lacuna `___` para cada item de `blanks`, na ordem.
```json
{"type": "fill_blank", "code": "___ idade = 30;", "language": "java",
 "blanks": [{"accept": ["int", "long"], "caseSensitive": true}]}
```
Normalização: remove espaços nas pontas e reduz espaços internos repetidos a um. Sem `caseSensitive`, compara sem diferenciar maiúsculas. Liste todas as respostas válidas em `accept`.

### `order`
Ordenar linhas de código ou passos. A interface embaralha de forma determinística.
```json
{"type": "order", "items": [{"id": "l1", "text": "int x = 1;"}, {"id": "l2", "text": "x++;"}], "answer": ["l1", "l2"]}
```
3 a 7 itens. `text` é Texto (string para código, localizado para passos em linguagem natural).

### `match`
```json
{"type": "match",
 "left": [{"id": "a", "text": "ArrayList"}, {"id": "b", "text": "HashMap"}],
 "right": [{"id": "x", "text": {"pt-BR": "lista ordenada", "en": "ordered list"}}, {"id": "y", "text": {"pt-BR": "pares chave-valor", "en": "key-value pairs"}}],
 "answer": {"a": "x", "b": "y"}}
```
2 a 5 pares, mesmo número dos dois lados.

### `output`
Interpretação de saída: o estudante digita o que o programa imprime.
```json
{"type": "output", "code": "System.out.println(2 + 3);", "language": "java", "accept": ["5"]}
```
Normalização: quebras de linha unificadas, espaços no fim de cada linha e linhas vazias finais removidos.

### `debug`
O estudante marca a linha com o erro (1 = primeira linha de `code`) e escolhe a correção.
```json
{"type": "debug", "language": "java",
 "code": "int x = 10\nSystem.out.println(x);",
 "bugLine": 1,
 "options": [{"id": "a", "text": "int x = 10;"}, {"id": "b", "text": "int x == 10"}],
 "answer": "a"}
```

### `flowchart`
Fluxograma com lacunas (`"slot": true`) a preencher com opções.
```json
{"type": "flowchart",
 "nodes": [{"id": "n1", "kind": "start", "label": {"pt-BR": "Início", "en": "Start"}}, {"id": "n2", "kind": "decision", "slot": true, "label": "?"}, {"id": "n3", "kind": "end", "label": {"pt-BR": "Fim", "en": "End"}}],
 "edges": [{"from": "n1", "to": "n2"}, {"from": "n2", "to": "n3"}],
 "options": [{"id": "a", "text": "nota >= 7?"}, {"id": "b", "text": "nota = 7"}],
 "answer": {"n2": "a"}}
```

### `code`
Desafio prático corrigido por casos de teste no executor isolado. Soluções alternativas são aceitas quando a saída confere.
```json
{"type": "code", "language": "java",
 "starter": "public class Main {\n  public static void main(String[] args) {\n    // seu código\n  }\n}",
 "tests": [{"stdin": "", "expected": "Olá, CodeCK!"}],
 "alternative": { "id": "java-ola-alt", "type": "output", "...": "..." }}
```
- `language`: `java` (classe `Main`), `c`, `cpp`, `csharp`, `python`, `javascript`, `typescript`, `sql`.
- `sql`: inclua `"setup": "CREATE TABLE ...; INSERT ..."` (SQLite). `expected` lista as linhas do resultado, colunas separadas por `|`, uma linha por registro.
- `alternative` é obrigatório: exercício estruturado equivalente usado quando o executor estiver indisponível ou offline. Ele também satisfaz o requisito da aula.
- A saída é comparada com a mesma normalização de `output`.

## Diagnóstico geral (`content/diagnostic.json`)

```json
{"schemaVersion": 1, "id": "diagnostico-geral", "version": 1, "languages": ["pt-BR", "en"],
 "questions": [ exercícios estruturados (sem `code`-type) com `difficulty` 1 a 3 e `competency` em ["logica", "algoritmos", "familiaridade"] ]}
```
O diagnóstico é adaptativo: começa no nível 2, sobe após acerto e desce após erro. Avalia lógica geral e familiaridade com programação, sem depender de uma linguagem específica.

## Trilhas (`content/tracks.json`)

```json
{"schemaVersion": 1, "version": 1, "tracks": [
  {"id": "front-end", "title": {...}, "description": {...},
   "steps": [{"courseId": "html", "moduleId": "html-m1"}, {"courseId": "css", "moduleId": "css-m1"}]}
]}
```
Trilhas reutilizam módulos por referência; não copie aulas.

## Checklist de revisão antes de publicar

1. Precisão técnica: código compila/roda na versão declarada em `standard`; saídas conferidas.
2. Progressão: dificuldade crescente na aula e no módulo; nova linguagem começa nos fundamentos.
3. Feedback: cada alternativa errada explica o equívoco; `explanation` explica o raciocínio, não só a resposta.
4. Acessibilidade: textos de opções compreensíveis fora de contexto visual; fluxogramas com rótulos textuais.
5. Traduções completas para os idiomas declarados no módulo.
6. Rode a validação (`npm run content:check` na raiz ou "Validar" na administração) e corrija os erros apontados.
