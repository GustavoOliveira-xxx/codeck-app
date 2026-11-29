package br.com.ck.codeck.content;

import br.com.ck.codeck.common.Ids;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * Normalização e forma canônica das respostas. A mesma lógica existe no frontend (src/lib/grading.ts) para a
 * correção offline por hash; os testes de paridade usam os mesmos casos (backend/src/test/resources/grading-cases.json).
 */
public final class Answers {
    private Answers() {}

    public static String normText(String s, boolean caseSensitive) {
        if (s == null) return "";
        String t = s.trim().replaceAll("\\s+", " ");
        return caseSensitive ? t : t.toLowerCase(Locale.ROOT);
    }

    public static String normOutput(String s) {
        if (s == null) return "";
        String[] lines = s.replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
        List<String> out = new ArrayList<>(Arrays.stream(lines).map(Answers::rstrip).toList());
        while (!out.isEmpty() && out.get(out.size() - 1).isEmpty()) out.remove(out.size() - 1);
        return String.join("\n", out);
    }

    private static String rstrip(String s) {
        int end = s.length();
        while (end > 0 && Character.isWhitespace(s.charAt(end - 1))) end--;
        return s.substring(0, end);
    }

    /** Forma canônica da resposta do estudante (ou do gabarito) para tipos de resposta única. */
    public static String canonical(String type, JsonNode answer) {
        if (answer == null || answer.isNull()) return "";
        return switch (type) {
            case "multiple_choice" -> answer.asText();
            case "true_false" -> String.valueOf(answer.asBoolean());
            case "order" -> {
                List<String> ids = new ArrayList<>();
                answer.forEach(n -> ids.add(n.asText()));
                yield String.join(",", ids);
            }
            case "match", "flowchart" -> {
                TreeMap<String, String> m = new TreeMap<>();
                answer.fields().forEachRemaining(e -> m.put(e.getKey(), e.getValue().asText()));
                yield m.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).collect(Collectors.joining(","));
            }
            case "debug" -> answer.path("line").asInt() + ":" + answer.path("option").asText();
            case "output" -> normOutput(answer.asText());
            default -> answer.toString();
        };
    }

    public static String hash(String exerciseId, String canonical) {
        return Ids.sha256(exerciseId + "|" + canonical);
    }
}
