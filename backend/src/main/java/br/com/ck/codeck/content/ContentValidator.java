package br.com.ck.codeck.content;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Validação autoritativa do contrato de conteúdo (docs/AUTORIA.md). Produz erros acionáveis no formato
 * "caminho: mensagem". O script scripts/validate-content.mjs aplica as mesmas regras para pré-checagem.
 */
public final class ContentValidator {
    public static final List<String> LANGS = List.of("pt-BR", "en");
    private static final Pattern ID = Pattern.compile("^[a-z0-9][a-z0-9-]*$");
    private static final Set<String> EX_TYPES = Set.of("multiple_choice", "true_false", "fill_blank", "order", "match", "output", "debug", "flowchart", "code");
    private static final Set<String> CODE_LANGS = Set.of("java", "c", "cpp", "csharp", "python", "javascript", "typescript", "sql");
    private static final Set<String> NODE_KINDS = Set.of("start", "end", "process", "decision", "io");
    private static final Set<String> BLOCKS = Set.of("text", "analogy", "code", "flowchart", "tip", "alternative");
    private static final Set<String> KINDS = Set.of("lesson", "mission", "challenge", "final");
    private static final Pattern BLANK = Pattern.compile("___");

    private final List<String> errors = new ArrayList<>();
    private final Map<String, String> ids = new LinkedHashMap<>();
    private final Set<String> levels = new HashSet<>();
    private final Set<String> comps = new HashSet<>();
    private final Map<String, String> lessonKinds = new HashMap<>();

    private ContentValidator() {}

    public static String kindOf(JsonNode doc) {
        if (doc.has("modules")) return "COURSE";
        if (doc.has("questions")) return "DIAGNOSTIC";
        if (doc.has("tracks")) return "TRACKS";
        return "UNKNOWN";
    }

    public static List<String> validate(JsonNode doc) {
        return switch (kindOf(doc)) {
            case "COURSE" -> new ContentValidator().course(doc);
            case "DIAGNOSTIC" -> new ContentValidator().diagnostic(doc);
            case "TRACKS" -> new ContentValidator().tracks(doc, null);
            default -> List.of("documento: tipo desconhecido (esperado curso com modules, diagnóstico com questions ou trilhas com tracks)");
        };
    }

    /** Valida trilhas conferindo referências contra os módulos publicados (courseId -> moduleIds). */
    public static List<String> validateTracks(JsonNode doc, Map<String, Set<String>> publishedModules) {
        return new ContentValidator().tracks(doc, publishedModules);
    }

    // ---------- helpers ----------
    private void err(String path, String msg) { errors.add(path + ": " + msg); }

    private void claim(JsonNode idNode, String path) {
        String id = idNode == null || !idNode.isTextual() ? null : idNode.asText();
        if (id == null || !ID.matcher(id).matches()) { err(path, "ID inválido \"" + id + "\""); return; }
        if (ids.containsKey(id)) err(path, "ID duplicado \"" + id + "\" (já usado em " + ids.get(id) + ")");
        else ids.put(id, path);
    }

    private void loc(JsonNode v, String path, List<String> langs, boolean required) {
        if (v == null || v.isNull() || v.isMissingNode()) { if (required) err(path, "texto obrigatório ausente"); return; }
        if (!v.isObject()) { err(path, "esperado texto localizado {\"pt-BR\": ..., \"en\": ...}"); return; }
        for (String l : langs) {
            JsonNode t = v.get(l);
            if (t == null || !t.isTextual() || t.asText().isBlank()) err(path, "tradução \"" + l + "\" ausente");
        }
        for (Iterator<String> it = v.fieldNames(); it.hasNext(); ) {
            String k = it.next();
            if (!LANGS.contains(k)) err(path, "idioma desconhecido \"" + k + "\"");
        }
    }

    private void loc(JsonNode v, String path, List<String> langs) { loc(v, path, langs, true); }

    private void text(JsonNode v, String path, List<String> langs) {
        if (v != null && v.isTextual()) { if (v.asText().isEmpty()) err(path, "texto vazio"); return; }
        loc(v, path, langs);
    }

    private static List<String> langs(JsonNode arr) {
        List<String> out = new ArrayList<>();
        if (arr != null && arr.isArray()) arr.forEach(n -> out.add(n.asText()));
        return out;
    }

    private static boolean isInt(JsonNode n) { return n != null && n.isIntegralNumber(); }

    private static int size(JsonNode n) { return n != null && n.isArray() ? n.size() : 0; }

    // ---------- course ----------
    private List<String> course(JsonNode c) {
        if (!isInt(c.get("schemaVersion")) || c.get("schemaVersion").asInt() != 1) err("schemaVersion", "deve ser 1");
        claim(c.get("id"), "id");
        String courseId = c.path("id").asText();
        if (!isInt(c.get("version")) || c.get("version").asInt() < 1) err("version", "inteiro >= 1");
        List<String> cl = langs(c.get("languages"));
        if (cl.isEmpty() || !LANGS.containsAll(cl)) err("languages", "use pt-BR, en");
        loc(c.get("title"), "title", cl);
        loc(c.get("description"), "description", cl);
        String completeness = c.path("completeness").asText();
        if (!Set.of("complete", "expanding").contains(completeness)) err("completeness", "complete ou expanding");
        loc(c.get("standard"), "standard", cl);
        if (c.has("versionCheck")) {
            if (!c.path("versionCheck").path("command").isTextual()) err("versionCheck.command", "obrigatório");
            loc(c.path("versionCheck").get("notes"), "versionCheck.notes", cl);
        }
        if (size(c.get("objectives")) == 0) err("objectives", "liste ao menos um objetivo");
        for (int i = 0; i < size(c.get("objectives")); i++) loc(c.get("objectives").get(i), "objectives[" + i + "]", cl);
        for (int i = 0; i < size(c.get("prerequisites")); i++) loc(c.get("prerequisites").get(i), "prerequisites[" + i + "]", cl);
        if (c.has("changelog")) loc(c.get("changelog"), "changelog", cl);
        for (int i = 0; i < size(c.get("levels")); i++) {
            JsonNode l = c.get("levels").get(i);
            claim(l.get("id"), "levels[" + i + "]");
            levels.add(l.path("id").asText());
            loc(l.get("title"), "levels[" + i + "].title", cl);
        }
        for (int i = 0; i < size(c.get("competencies")); i++) {
            JsonNode k = c.get("competencies").get(i);
            claim(k.get("id"), "competencies[" + i + "]");
            comps.add(k.path("id").asText());
            loc(k.get("title"), "competencies[" + i + "].title", cl);
        }
        boolean anyAvailable = false;
        boolean allAvailable = true;
        for (int mi = 0; mi < size(c.get("modules")); mi++) {
            JsonNode m = c.get("modules").get(mi);
            String p = "modules[" + mi + "]";
            claim(m.get("id"), p + ".id");
            List<String> ml = langs(m.get("languages"));
            if (ml.isEmpty() || !cl.containsAll(ml)) err(p + ".languages", "subconjunto não vazio de languages do curso");
            if (!levels.contains(m.path("level").asText())) err(p + ".level", "nível inexistente \"" + m.path("level").asText() + "\"");
            loc(m.get("title"), p + ".title", cl);
            loc(m.get("summary"), p + ".summary", cl);
            String status = m.path("status").asText();
            if (!Set.of("available", "expanding").contains(status)) err(p + ".status", "available ou expanding");
            if ("available".equals(status)) anyAvailable = true; else allAvailable = false;
            boolean hasLessons = false;
            for (int ui = 0; ui < size(m.get("units")); ui++) {
                JsonNode u = m.get("units").get(ui);
                String up = p + ".units[" + ui + "]";
                claim(u.get("id"), up + ".id");
                loc(u.get("title"), up + ".title", ml);
                for (int li = 0; li < size(u.get("lessons")); li++) {
                    hasLessons = true;
                    lesson(u.get("lessons").get(li), up + ".lessons[" + li + "]", ml, Set.of("lesson", "mission"));
                }
            }
            if ("available".equals(status) && !hasLessons) err(p + ".units", "módulo disponível precisa de aulas");
            if (m.has("challenge")) lesson(m.get("challenge"), p + ".challenge", ml, Set.of("challenge"));
        }
        if (!anyAvailable) err("modules", "ao menos um módulo disponível");
        if (c.has("finalAssessment")) lesson(c.get("finalAssessment"), "finalAssessment", cl, Set.of("final"));
        for (var e : ids.entrySet()) {
            String id = e.getKey();
            if (!id.equals(courseId) && !levels.contains(id) && !id.startsWith(courseId + "-")) err(e.getValue(), "ID \"" + id + "\" deve começar com \"" + courseId + "-\"");
        }
        if ("complete".equals(completeness)) {
            if (!c.has("finalAssessment")) err("finalAssessment", "obrigatório em curso complete");
            if (!allAvailable) err("completeness", "curso complete não pode ter módulos em expansão");
        }
        for (int i = 0; i < size(c.get("projects")); i++) {
            JsonNode pr = c.get("projects").get(i);
            String p = "projects[" + i + "]";
            claim(pr.get("id"), p + ".id");
            loc(pr.get("title"), p + ".title", cl);
            loc(pr.get("description"), p + ".description", cl);
            if (size(pr.get("missions")) == 0) err(p + ".missions", "obrigatório");
            for (JsonNode mid : pr.path("missions")) {
                if (!"mission".equals(lessonKinds.get(mid.asText()))) err(p + ".missions", "\"" + mid.asText() + "\" não é aula kind=mission");
            }
        }
        return errors;
    }

    private void lesson(JsonNode l, String path, List<String> langs, Set<String> expected) {
        if (l == null || !l.isObject()) { err(path, "aula inválida"); return; }
        claim(l.get("id"), path + ".id");
        String kind = l.path("kind").asText();
        if (!KINDS.contains(kind) || !expected.contains(kind)) err(path + ".kind", "esperado " + String.join(" ou ", expected));
        lessonKinds.put(l.path("id").asText(), kind);
        loc(l.get("title"), path + ".title", langs);
        loc(l.get("objective"), path + ".objective", langs);
        JsonNode minutes = l.get("minutes");
        if (!isInt(minutes) || minutes.asInt() < 2 || minutes.asInt() > 20) err(path + ".minutes", "2 a 20");
        for (JsonNode k : l.path("competencies")) if (!comps.contains(k.asText())) err(path + ".competencies", "competência inexistente \"" + k.asText() + "\"");
        for (int i = 0; i < size(l.get("content")); i++) {
            JsonNode b = l.get("content").get(i);
            String p = path + ".content[" + i + "]";
            String type = b.path("type").asText();
            if (!BLOCKS.contains(type)) { err(p, "tipo de bloco desconhecido \"" + type + "\""); continue; }
            switch (type) {
                case "code" -> {
                    if (!b.path("code").isTextual()) err(p, "code obrigatório");
                    if (b.has("caption")) loc(b.get("caption"), p + ".caption", langs);
                }
                case "flowchart" -> {
                    flow(b, p, langs);
                    if (b.has("caption")) loc(b.get("caption"), p + ".caption", langs);
                }
                default -> loc(b.get("body"), p + ".body", langs);
            }
        }
        if ("lesson".equals(kind) && size(l.get("content")) == 0) err(path + ".content", "aula precisa de explicação");
        JsonNode ex = l.get("exercises");
        if (size(ex) == 0) err(path + ".exercises", "ao menos um exercício");
        boolean anyRequired = false;
        for (int i = 0; i < size(ex); i++) {
            if (!ex.get(i).path("required").isBoolean() || ex.get(i).path("required").asBoolean()) anyRequired = true;
            exercise(ex.get(i), path + ".exercises[" + i + "]", langs, false);
        }
        if (size(ex) > 0 && !anyRequired) err(path + ".exercises", "ao menos um exercício obrigatório");
        if (l.has("passScore")) {
            double ps = l.path("passScore").asDouble(-1);
            if (!l.get("passScore").isNumber() || ps <= 0 || ps > 1) err(path + ".passScore", "entre 0 e 1");
        }
    }

    private List<JsonNode> flow(JsonNode b, String path, List<String> langs) {
        List<JsonNode> nodes = new ArrayList<>();
        b.path("nodes").forEach(nodes::add);
        if (nodes.size() < 2) err(path + ".nodes", "ao menos 2 nós");
        Set<String> ns = new HashSet<>();
        for (int i = 0; i < nodes.size(); i++) {
            JsonNode n = nodes.get(i);
            String id = n.path("id").asText("");
            if (id.isEmpty() || !ns.add(id)) err(path + ".nodes[" + i + "]", "id ausente ou repetido");
            if (!NODE_KINDS.contains(n.path("kind").asText())) err(path + ".nodes[" + i + "].kind", String.join(", ", NODE_KINDS));
            text(n.get("label"), path + ".nodes[" + i + "].label", langs);
        }
        for (int i = 0; i < size(b.get("edges")); i++) {
            JsonNode e = b.get("edges").get(i);
            if (!ns.contains(e.path("from").asText()) || !ns.contains(e.path("to").asText())) err(path + ".edges[" + i + "]", "from/to devem referenciar nós");
            if (e.has("label")) text(e.get("label"), path + ".edges[" + i + "].label", langs);
        }
        return nodes;
    }

    private Set<String> options(JsonNode e, String path, List<String> langs, int min, int max) {
        Set<String> s = new HashSet<>();
        int n = size(e.get("options"));
        if (n < min || n > max) { err(path + ".options", min + " a " + max + " opções"); return s; }
        for (int i = 0; i < n; i++) {
            JsonNode o = e.get("options").get(i);
            String id = o.path("id").asText("");
            if (id.isEmpty() || !s.add(id)) err(path + ".options[" + i + "]", "id ausente ou repetido");
            text(o.get("text"), path + ".options[" + i + "].text", langs);
            if (o.has("feedback")) loc(o.get("feedback"), path + ".options[" + i + "].feedback", langs);
        }
        return s;
    }

    private void exercise(JsonNode e, String path, List<String> langs, boolean variant) {
        if (e == null || !e.isObject()) { err(path, "exercício inválido"); return; }
        claim(e.get("id"), path + ".id");
        String type = e.path("type").asText();
        if (!EX_TYPES.contains(type)) { err(path, "type desconhecido \"" + type + "\""); return; }
        int d = e.path("difficulty").asInt(0);
        if (!isInt(e.get("difficulty")) || d < 1 || d > 3) err(path + ".difficulty", "1, 2 ou 3");
        if (!comps.contains(e.path("competency").asText())) err(path + ".competency", "competência inexistente \"" + e.path("competency").asText() + "\"");
        loc(e.get("prompt"), path + ".prompt", langs);
        loc(e.get("explanation"), path + ".explanation", langs);
        if (e.has("hint")) loc(e.get("hint"), path + ".hint", langs);
        switch (type) {
            case "multiple_choice" -> {
                Set<String> s = options(e, path, langs, 2, 5);
                if (!s.contains(e.path("answer").asText(null))) err(path + ".answer", "deve ser o id de uma opção");
            }
            case "true_false" -> { if (!e.path("answer").isBoolean()) err(path + ".answer", "true ou false"); }
            case "fill_blank" -> {
                String src = e.path("code").isTextual() ? e.path("code").asText() : e.path("prompt").path(langs.isEmpty() ? "pt-BR" : langs.get(0)).asText("");
                int count = 0;
                Matcher mm = BLANK.matcher(src);
                while (mm.find()) count++;
                int nb = size(e.get("blanks"));
                if (nb == 0) err(path + ".blanks", "obrigatório");
                else {
                    if (count != nb) err(path + ".blanks", "há " + count + " lacunas \"___\" e " + nb + " blanks");
                    for (int i = 0; i < nb; i++) {
                        JsonNode acc = e.get("blanks").get(i).get("accept");
                        boolean ok = acc != null && acc.isArray() && !acc.isEmpty();
                        if (ok) for (JsonNode a : acc) if (!a.isTextual() || a.asText().isBlank()) ok = false;
                        if (!ok) err(path + ".blanks[" + i + "].accept", "lista de respostas aceitas");
                    }
                }
            }
            case "order" -> {
                int n = size(e.get("items"));
                if (n < 3 || n > 7) { err(path + ".items", "3 a 7 itens"); break; }
                Set<String> s = new HashSet<>();
                for (int i = 0; i < n; i++) {
                    s.add(e.get("items").get(i).path("id").asText());
                    text(e.get("items").get(i).get("text"), path + ".items[" + i + "].text", langs);
                }
                if (s.size() != n) err(path + ".items", "ids repetidos");
                JsonNode a = e.get("answer");
                Set<String> as = new HashSet<>();
                boolean ok = a != null && a.isArray() && a.size() == n;
                if (ok) for (JsonNode x : a) if (!s.contains(x.asText()) || !as.add(x.asText())) ok = false;
                if (!ok) err(path + ".answer", "permutação de todos os ids de items");
            }
            case "match" -> {
                int nl = size(e.get("left")), nr = size(e.get("right"));
                if (nl < 2 || nl > 5 || nl != nr) { err(path, "2 a 5 pares, mesmo número nos dois lados"); break; }
                Set<String> ls = new HashSet<>(), rs = new HashSet<>();
                for (int i = 0; i < nl; i++) {
                    ls.add(e.get("left").get(i).path("id").asText());
                    rs.add(e.get("right").get(i).path("id").asText());
                    text(e.get("left").get(i).get("text"), path + ".left[" + i + "].text", langs);
                    text(e.get("right").get(i).get("text"), path + ".right[" + i + "].text", langs);
                }
                JsonNode a = e.path("answer");
                Set<String> used = new HashSet<>();
                boolean ok = a.isObject() && a.size() == nl;
                if (ok) for (Iterator<Map.Entry<String, JsonNode>> it = a.fields(); it.hasNext(); ) {
                    var en = it.next();
                    if (!ls.contains(en.getKey()) || !rs.contains(en.getValue().asText()) || !used.add(en.getValue().asText())) ok = false;
                }
                if (!ok) err(path + ".answer", "mapa left.id -> right.id cobrindo todos os pares sem repetir");
            }
            case "output" -> {
                if (!e.path("code").isTextual()) err(path + ".code", "obrigatório");
                if (size(e.get("accept")) == 0) err(path + ".accept", "obrigatório");
            }
            case "debug" -> {
                Set<String> s = options(e, path, langs, 2, 5);
                if (!s.contains(e.path("answer").asText(null))) err(path + ".answer", "id de opção");
                int lines = e.path("code").isTextual() ? e.path("code").asText().split("\n", -1).length : 0;
                int bug = e.path("bugLine").asInt(0);
                if (!isInt(e.get("bugLine")) || bug < 1 || bug > lines) err(path + ".bugLine", "linha entre 1 e " + lines);
            }
            case "flowchart" -> {
                Set<String> s = options(e, path, langs, 2, 6);
                List<JsonNode> nodes = flow(e, path, langs);
                List<String> slots = nodes.stream().filter(n -> n.path("slot").asBoolean(false)).map(n -> n.path("id").asText()).toList();
                if (slots.isEmpty()) err(path + ".nodes", "ao menos um nó com slot: true");
                JsonNode a = e.path("answer");
                boolean ok = a.isObject() && a.size() == slots.size();
                if (ok) for (String sl : slots) if (!s.contains(a.path(sl).asText(""))) ok = false;
                if (!ok) err(path + ".answer", "mapa slot -> id de opção para cada slot");
            }
            case "code" -> {
                if (variant) err(path, "variantes não podem ser do tipo code");
                if (!CODE_LANGS.contains(e.path("language").asText())) err(path + ".language", String.join(", ", CODE_LANGS));
                if (!e.path("starter").isTextual()) err(path + ".starter", "obrigatório");
                boolean ok = size(e.get("tests")) > 0;
                if (ok) for (JsonNode t : e.get("tests")) if (!t.path("expected").isTextual()) ok = false;
                if (!ok) err(path + ".tests", "lista de {stdin, expected}");
                if ("sql".equals(e.path("language").asText()) && !e.path("setup").isTextual()) err(path + ".setup", "obrigatório para sql");
                JsonNode alt = e.get("alternative");
                if (alt == null || !alt.isObject()) err(path + ".alternative", "obrigatório");
                else if ("code".equals(alt.path("type").asText())) err(path + ".alternative", "não pode ser code");
                else exercise(alt, path + ".alternative", langs, true);
            }
            default -> { }
        }
        if (e.has("variants")) {
            if (variant) err(path + ".variants", "variantes não têm variants");
            else for (int i = 0; i < size(e.get("variants")); i++) exercise(e.get("variants").get(i), path + ".variants[" + i + "]", langs, true);
        }
    }

    // ---------- diagnostic ----------
    private List<String> diagnostic(JsonNode d) {
        if (d.path("schemaVersion").asInt() != 1) err("schemaVersion", "deve ser 1");
        if (!"diagnostico-geral".equals(d.path("id").asText())) err("id", "deve ser diagnostico-geral");
        if (!isInt(d.get("version")) || d.get("version").asInt() < 1) err("version", "inteiro >= 1");
        List<String> dl = langs(d.get("languages"));
        if (dl.isEmpty() || !LANGS.containsAll(dl)) err("languages", "use pt-BR, en");
        comps.addAll(Set.of("logica", "algoritmos", "familiaridade"));
        int[] perLevel = new int[4];
        for (int i = 0; i < size(d.get("questions")); i++) {
            JsonNode q = d.get("questions").get(i);
            exercise(q, "questions[" + i + "]", dl, true);
            if ("code".equals(q.path("type").asText())) err("questions[" + i + "]", "diagnóstico não usa code");
            int lv = q.path("difficulty").asInt(0);
            if (lv >= 1 && lv <= 3) perLevel[lv]++;
        }
        for (int lv = 1; lv <= 3; lv++) if (perLevel[lv] < 3) err("questions", "ao menos 3 questões de dificuldade " + lv);
        return errors;
    }

    // ---------- tracks ----------
    private List<String> tracks(JsonNode t, Map<String, Set<String>> published) {
        if (t.path("schemaVersion").asInt() != 1) err("schemaVersion", "deve ser 1");
        if (!isInt(t.get("version")) || t.get("version").asInt() < 1) err("version", "inteiro >= 1");
        for (int i = 0; i < size(t.get("tracks")); i++) {
            JsonNode tr = t.get("tracks").get(i);
            String p = "tracks[" + i + "]";
            claim(tr.get("id"), p + ".id");
            loc(tr.get("title"), p + ".title", LANGS);
            loc(tr.get("description"), p + ".description", LANGS);
            if (size(tr.get("steps")) == 0) err(p + ".steps", "obrigatório");
            for (int s = 0; s < size(tr.get("steps")); s++) {
                JsonNode st = tr.get("steps").get(s);
                String course = st.path("courseId").asText(""), module = st.path("moduleId").asText("");
                if (course.isEmpty() || module.isEmpty()) err(p + ".steps[" + s + "]", "courseId e moduleId obrigatórios");
                else if (published != null && (!published.containsKey(course) || !published.get(course).contains(module)))
                    err(p + ".steps[" + s + "]", "módulo " + course + "/" + module + " não está publicado");
            }
        }
        return errors;
    }
}
