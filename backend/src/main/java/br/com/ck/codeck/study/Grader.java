package br.com.ck.codeck.study;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.content.Answers;
import br.com.ck.codeck.executor.ExecutorClient;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class Grader {
    private final ExecutorClient executor;
    private final AiCodeReviewer ai;

    public Grader(ExecutorClient executor, AiCodeReviewer ai) { this.executor = executor; this.ai = ai; }

    public record TestResult(int index, boolean passed, boolean hidden, String stdin, String expected, String actual) {}

    public record Grade(boolean correct, String status, JsonNode feedback, JsonNode explanation, JsonNode solution,
                        List<TestResult> tests, String stderr, String reviewer) {
        public Grade(boolean correct, String status, JsonNode feedback, JsonNode explanation, JsonNode solution, List<TestResult> tests, String stderr) {
            this(correct, status, feedback, explanation, solution, tests, stderr, null);
        }
    }

    public Grade grade(JsonNode ex, JsonNode answer) {
        String type = ex.path("type").asText();
        if ("code".equals(type)) return gradeCode(ex, answer);
        boolean correct = check(ex, answer);
        JsonNode feedback = null;
        if (("multiple_choice".equals(type) || "debug".equals(type)) && answer != null) {
            String chosen = "debug".equals(type) ? answer.path("option").asText() : answer.asText();
            for (JsonNode o : ex.path("options")) if (o.path("id").asText().equals(chosen) && o.has("feedback")) feedback = o.get("feedback");
        }
        return new Grade(correct, "GRADED", feedback, ex.get("explanation"), solution(ex), List.of(), null);
    }

    public static boolean check(JsonNode ex, JsonNode a) {
        if (a == null || a.isNull() || a.isMissingNode()) return false;
        String type = ex.path("type").asText();
        return switch (type) {
            case "multiple_choice" -> a.isTextual() && a.asText().equals(ex.path("answer").asText());
            case "true_false" -> a.isBoolean() && a.asBoolean() == ex.path("answer").asBoolean();
            case "fill_blank" -> {
                JsonNode blanks = ex.path("blanks");
                if (!a.isArray() || a.size() != blanks.size()) yield false;
                for (int i = 0; i < blanks.size(); i++) {
                    boolean cs = blanks.get(i).path("caseSensitive").asBoolean(false);
                    String given = Answers.normText(a.get(i).asText(), cs);
                    boolean ok = false;
                    for (JsonNode acc : blanks.get(i).path("accept")) if (Answers.normText(acc.asText(), cs).equals(given)) ok = true;
                    if (!ok) yield false;
                }
                yield true;
            }
            case "order" -> a.isArray() && Answers.canonical("order", a).equals(Answers.canonical("order", ex.get("answer")));
            case "match", "flowchart" -> a.isObject() && Answers.canonical(type, a).equals(Answers.canonical(type, ex.get("answer")));
            case "output" -> {
                String given = Answers.normOutput(a.asText());
                for (JsonNode acc : ex.path("accept")) if (Answers.normOutput(acc.asText()).equals(given)) yield true;
                yield false;
            }
            case "debug" -> a.isObject() && a.path("line").asInt() == ex.path("bugLine").asInt() && a.path("option").asText().equals(ex.path("answer").asText());
            default -> false;
        };
    }

    public static JsonNode solution(JsonNode ex) {
        String type = ex.path("type").asText();
        return switch (type) {
            case "fill_blank" -> {
                ArrayNode arr = Json.MAPPER.createArrayNode();
                ex.path("blanks").forEach(b -> arr.add(b.path("accept").path(0).asText()));
                yield arr;
            }
            case "output" -> ex.path("accept").path(0);
            case "debug" -> Json.object().put("line", ex.path("bugLine").asInt()).set("option", ex.get("answer"));
            case "code" -> null;
            default -> ex.get("answer");
        };
    }

    private Grade gradeCode(JsonNode ex, JsonNode answer) {
        String source = answer == null ? "" : (answer.isTextual() ? answer.asText() : answer.path("source").asText(""));
        String lang = ex.path("language").asText();
        String setup = ex.has("setup") ? ex.get("setup").asText() : null;
        List<TestResult> results = new ArrayList<>();
        JsonNode tests = ex.path("tests");
        List<String> stdins = new ArrayList<>();
        tests.forEach(t -> stdins.add(t.path("stdin").asText("")));
        if (ai.enabled()) return gradeWithAi(ex, lang, source, stdins, setup);
        ExecutorClient.BatchResult batch = executor.runBatch(lang, source, stdins, setup);
        if (batch.failure() != null) {
            ExecutorClient.ExecResult r = batch.failure();
            if ("UNAVAILABLE".equals(r.status())) return new Grade(false, "EXEC_UNAVAILABLE", null, ex.get("explanation"), null, List.of(), null);
            JsonNode t = tests.path(0);
            results.add(new TestResult(0, false, false, t.path("stdin").asText(""), t.path("expected").asText(), r.stdout()));
            return new Grade(false, r.status(), null, ex.get("explanation"), null, results, truncate(r.stderr()));
        }
        for (int i = 0; i < tests.size(); i++) {
            JsonNode t = tests.get(i);
            if (i >= batch.runs().size()) return new Grade(false, "EXEC_UNAVAILABLE", null, ex.get("explanation"), null, List.of(), null);
            ExecutorClient.ExecResult r = batch.runs().get(i);
            boolean hidden = i > 0;
            if (!r.ok()) {
                results.add(new TestResult(i, false, hidden, hidden ? null : t.path("stdin").asText(""), hidden ? null : t.path("expected").asText(), hidden ? null : r.stdout()));
                return new Grade(false, r.status(), null, ex.get("explanation"), null, results, truncate(r.stderr()));
            }
            boolean pass = Answers.normOutput(r.stdout()).equals(Answers.normOutput(t.path("expected").asText()));
            results.add(new TestResult(i, pass, hidden, hidden ? null : t.path("stdin").asText(""), hidden ? null : t.path("expected").asText(), hidden ? null : truncate(r.stdout())));
            if (!pass) return new Grade(false, "WRONG_OUTPUT", null, ex.get("explanation"), null, results, null);
        }
        return new Grade(true, "GRADED", null, ex.get("explanation"), null, results, null);
    }

    private Grade gradeWithAi(JsonNode ex, String lang, String source, List<String> stdins, String setup) {
        JsonNode tests = ex.path("tests");
        AiCodeReviewer.Review r = ai.review(lang, ex.path("prompt").path("pt-BR").asText(ex.path("prompt").path("en").asText("")), source, stdins, setup);
        if (r == null) return new Grade(false, "EXEC_UNAVAILABLE", null, ex.get("explanation"), null, List.of(), null);
        ObjectNode feedback = Json.object();
        if (!r.feedbackPt().isBlank()) feedback.put("pt-BR", r.feedbackPt());
        if (!r.feedbackEn().isBlank()) feedback.put("en", r.feedbackEn());
        JsonNode fb = feedback.isEmpty() ? null : feedback;
        List<TestResult> results = new ArrayList<>();
        if (!r.compiles()) {
            JsonNode t = tests.path(0);
            results.add(new TestResult(0, false, false, t.path("stdin").asText(""), t.path("expected").asText(), ""));
            return new Grade(false, "COMPILE_ERROR", fb, ex.get("explanation"), null, results, truncate(r.compileError().isBlank() ? null : r.compileError()), "ai");
        }
        for (int i = 0; i < tests.size(); i++) {
            JsonNode t = tests.get(i);
            boolean hidden = i > 0;
            String out = r.outputs().get(i);
            boolean pass = Answers.normOutput(out).equals(Answers.normOutput(t.path("expected").asText()));
            results.add(new TestResult(i, pass, hidden, hidden ? null : t.path("stdin").asText(""), hidden ? null : t.path("expected").asText(), hidden ? null : truncate(out)));
            if (!pass) return new Grade(false, "WRONG_OUTPUT", fb, ex.get("explanation"), null, results, null, "ai");
        }
        return new Grade(true, "GRADED", fb, ex.get("explanation"), null, results, null, "ai");
    }

    private static String truncate(String s) {
        if (s == null) return null;
        return s.length() > 4000 ? s.substring(0, 4000) + "\n…" : s;
    }

    public static ObjectNode toJson(Grade g) {
        ObjectNode o = Json.object();
        o.put("correct", g.correct());
        o.put("status", g.status());
        if (g.feedback() != null) o.set("feedback", g.feedback());
        if (g.explanation() != null) o.set("explanation", g.explanation());
        if (!g.tests().isEmpty()) o.set("tests", Json.MAPPER.valueToTree(g.tests()));
        if (g.stderr() != null) o.put("stderr", g.stderr());
        if (g.reviewer() != null) o.put("reviewer", g.reviewer());
        return o;
    }
}
