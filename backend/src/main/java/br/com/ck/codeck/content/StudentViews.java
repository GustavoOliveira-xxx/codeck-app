package br.com.ck.codeck.content;

import br.com.ck.codeck.common.Json;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Modelos lidos pelo estudante: removem gabaritos, feedback por alternativa e testes ocultos, embaralham de forma
 * determinística e acrescentam a chave offline (hashes) para correção de estudo sem rede.
 */
public final class StudentViews {
    private StudentViews() {}

    public static ObjectNode lesson(CourseIndex.LessonRef ref) {
        JsonNode l = ref.node();
        ObjectNode out = Json.object();
        out.put("id", ref.id());
        out.put("courseId", ref.courseId());
        if (ref.moduleId() != null) out.put("moduleId", ref.moduleId());
        out.put("kind", ref.kind());
        out.set("title", l.get("title"));
        out.set("objective", l.get("objective"));
        out.put("minutes", l.path("minutes").asInt(5));
        out.set("competencies", l.path("competencies"));
        out.set("content", l.has("content") ? l.get("content") : Json.MAPPER.createArrayNode());
        if (ref.scored()) out.put("passScore", ref.passScore());
        ArrayNode ex = out.putArray("exercises");
        l.path("exercises").forEach(e -> ex.add(exercise(e, true)));
        return out;
    }

    public static ObjectNode exercise(JsonNode e, boolean withVariants) {
        String id = e.path("id").asText();
        String type = e.path("type").asText();
        ObjectNode o = Json.object();
        for (String f : new String[]{"id", "type", "difficulty", "competency", "prompt", "code", "language", "hint", "starter", "nodes", "edges", "left"}) {
            if (e.has(f)) o.set(f, e.get(f));
        }
        o.put("required", e.path("required").asBoolean(true));
        if (e.has("options")) {
            ArrayNode opts = o.putArray("options");
            e.get("options").forEach(op -> {
                ObjectNode x = Json.object();
                x.set("id", op.get("id"));
                x.set("text", op.get("text"));
                opts.add(x);
            });
        }
        if ("order".equals(type)) o.set("items", shuffled(e.get("items"), id, e.get("answer")));
        if ("match".equals(type)) o.set("right", shuffled(e.get("right"), id + ":r", null));
        if ("fill_blank".equals(type)) {
            ArrayNode bl = o.putArray("blanks");
            e.path("blanks").forEach(b -> bl.addObject().put("caseSensitive", b.path("caseSensitive").asBoolean(false)));
        }
        if ("code".equals(type)) {
            ArrayNode ex = o.putArray("examples");
            if (e.path("tests").size() > 0) ex.add(e.path("tests").get(0));
            o.put("hiddenTests", Math.max(0, e.path("tests").size() - 1));
            if (e.has("setup")) o.set("setup", e.get("setup"));
            if (e.has("alternative")) o.set("alternative", exercise(e.get("alternative"), false));
        } else {
            o.set("offlineKey", offlineKey(e));
        }
        if (withVariants && e.has("variants")) {
            ArrayNode vs = o.putArray("variants");
            e.get("variants").forEach(v -> vs.add(exercise(v, false)));
        }
        return o;
    }

    /** Hashes das respostas aceitas (sha256 de "id|canônico"). Permite feedback offline sem expor o gabarito em claro. */
    public static ObjectNode offlineKey(JsonNode e) {
        String id = e.path("id").asText();
        String type = e.path("type").asText();
        ObjectNode k = Json.object();
        k.put("alg", "sha256");
        switch (type) {
            case "fill_blank" -> {
                ArrayNode blanks = k.putArray("blanks");
                e.path("blanks").forEach(b -> {
                    boolean cs = b.path("caseSensitive").asBoolean(false);
                    ArrayNode hs = blanks.addArray();
                    b.path("accept").forEach(a -> hs.add(Answers.hash(id, Answers.normText(a.asText(), cs))));
                });
            }
            case "output" -> {
                ArrayNode hs = k.putArray("h");
                e.path("accept").forEach(a -> hs.add(Answers.hash(id, Answers.normOutput(a.asText()))));
            }
            case "debug" -> {
                ObjectNode ans = Json.object();
                ans.put("line", e.path("bugLine").asInt());
                ans.set("option", e.get("answer"));
                k.putArray("h").add(Answers.hash(id, Answers.canonical("debug", ans)));
            }
            default -> k.putArray("h").add(Answers.hash(id, Answers.canonical(type, e.get("answer"))));
        }
        return k;
    }

    /** Embaralhamento determinístico (semente = id do exercício) que evita devolver a ordem correta. */
    static ArrayNode shuffled(JsonNode items, String seed, JsonNode answerOrder) {
        List<JsonNode> list = new ArrayList<>();
        if (items != null) items.forEach(list::add);
        Random r = new Random(seed.hashCode());
        for (int attempt = 0; attempt < 5; attempt++) {
            java.util.Collections.shuffle(list, r);
            if (answerOrder == null || list.size() < 2 || !sameOrder(list, answerOrder)) break;
        }
        ArrayNode out = Json.MAPPER.createArrayNode();
        list.forEach(out::add);
        return out;
    }

    private static boolean sameOrder(List<JsonNode> list, JsonNode answer) {
        for (int i = 0; i < list.size(); i++) if (!list.get(i).path("id").asText().equals(answer.path(i).asText())) return false;
        return true;
    }
}
