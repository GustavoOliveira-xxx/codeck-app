package br.com.ck.codeck.support;

import br.com.ck.codeck.common.Json;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** Lê o conteúdo de autoria do repositório para montar respostas corretas e erradas nos testes. */
public final class Answers {
    private Answers() {}

    public static JsonNode course(String id) {
        try { return Json.read(Files.readString(Path.of("../content/courses/" + id + ".json"))); } catch (Exception e) { throw new RuntimeException(e); }
    }

    public static List<JsonNode> lessons(JsonNode course) {
        List<JsonNode> out = new ArrayList<>();
        course.path("modules").forEach(m -> m.path("units").forEach(u -> u.path("lessons").forEach(out::add)));
        return out;
    }

    public static JsonNode correct(JsonNode ex) {
        return switch (ex.path("type").asText()) {
            case "fill_blank" -> {
                ArrayNode a = Json.MAPPER.createArrayNode();
                ex.path("blanks").forEach(b -> a.add(b.path("accept").get(0).asText()));
                yield a;
            }
            case "output" -> ex.path("accept").get(0);
            case "debug" -> Json.object().put("line", ex.path("bugLine").asInt()).set("option", ex.get("answer"));
            default -> ex.get("answer");
        };
    }

    public static JsonNode wrong(JsonNode ex) {
        return switch (ex.path("type").asText()) {
            case "true_false" -> Json.MAPPER.getNodeFactory().booleanNode(!ex.path("answer").asBoolean());
            case "fill_blank" -> { ArrayNode a = Json.MAPPER.createArrayNode(); ex.path("blanks").forEach(b -> a.add("zzz")); yield a; }
            case "debug" -> Json.object().put("line", 999).put("option", "zzz");
            case "order", "match", "flowchart" -> Json.object();
            default -> Json.MAPPER.getNodeFactory().textNode("zzz-errado");
        };
    }
}
