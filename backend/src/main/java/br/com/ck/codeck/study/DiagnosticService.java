package br.com.ck.codeck.study;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.StudentViews;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Diagnóstico geral adaptativo de lógica e familiaridade: começa na dificuldade 2, sobe após acerto e desce após erro.
 * Pode ser pulado e retomado; refazer reinicia o estado. Competências específicas são avaliadas no percurso.
 */
@Service
public class DiagnosticService {
    public static final int LENGTH = 8;
    private final JdbcClient db;
    private final Clock clock;
    private final ContentService content;

    public DiagnosticService(JdbcClient db, Clock clock, ContentService content) {
        this.db = db; this.clock = clock; this.content = content;
    }

    private JsonNode bank() {
        return content.publishedDocument(ContentService.DIAGNOSTIC_ID).orElseThrow(() -> ApiException.notFound("Diagnóstico"));
    }

    public ObjectNode state(String userId) {
        Optional<Map<String, Object>> row = row(userId);
        ObjectNode out = Json.object();
        if (row.isEmpty()) { out.put("status", "NOT_STARTED"); out.put("length", LENGTH); return out; }
        String status = (String) row.get().get("status");
        ArrayNode answers = (ArrayNode) Json.read((String) row.get().get("answers_json"));
        out.put("status", status);
        out.put("answered", answers.size());
        out.put("length", LENGTH);
        if (row.get().get("result_level") != null) out.put("level", (String) row.get().get("result_level"));
        if ("IN_PROGRESS".equals(status) || "SKIPPED".equals(status)) {
            JsonNode q = nextQuestion(answers, ((Number) row.get().get("current_difficulty")).intValue());
            if (q != null) out.set("question", StudentViews.exercise(q, false));
        }
        return out;
    }

    @Transactional
    public ObjectNode start(String userId, boolean restart) {
        Optional<Map<String, Object>> row = row(userId);
        if (row.isPresent() && !restart) {
            db.sql("UPDATE diagnostic_states SET status = 'IN_PROGRESS' WHERE user_id = ? AND status = 'SKIPPED'").param(userId).update();
            return state(userId);
        }
        db.sql("DELETE FROM diagnostic_states WHERE user_id = ?").param(userId).update();
        db.sql("INSERT INTO diagnostic_states (user_id, status, current_difficulty, answers_json, started_at) VALUES (?, 'IN_PROGRESS', 2, '[]', ?)")
                .params(userId, Times.ts(clock.instant())).update();
        return state(userId);
    }

    @Transactional
    public ObjectNode skip(String userId) {
        if (row(userId).isEmpty()) start(userId, false);
        db.sql("UPDATE diagnostic_states SET status = 'SKIPPED' WHERE user_id = ? AND status = 'IN_PROGRESS'").param(userId).update();
        return state(userId);
    }

    @Transactional
    public ObjectNode answer(String userId, String questionId, JsonNode answer) {
        Map<String, Object> row = row(userId).orElseThrow(() -> ApiException.badRequest("not_started", "Inicie o diagnóstico"));
        if ("COMPLETED".equals(row.get("status"))) throw ApiException.conflict("completed", "Diagnóstico já concluído; use refazer");
        ArrayNode answers = (ArrayNode) Json.read((String) row.get("answers_json"));
        int difficulty = ((Number) row.get("current_difficulty")).intValue();
        JsonNode expected = nextQuestion(answers, difficulty);
        if (expected == null || !expected.path("id").asText().equals(questionId)) throw ApiException.badRequest("unexpected_question", "Responda a questão atual");
        boolean correct = Grader.check(expected, answer);
        answers.addObject().put("id", questionId).put("difficulty", expected.path("difficulty").asInt()).put("competency", expected.path("competency").asText()).put("correct", correct);
        int next = correct ? Math.min(3, difficulty + 1) : Math.max(1, difficulty - 1);
        boolean done = answers.size() >= LENGTH || nextQuestion(answers, next) == null;
        String level = done ? level(answers) : null;
        db.sql("UPDATE diagnostic_states SET current_difficulty = ?, answers_json = ?, status = ?, result_level = ?, completed_at = ? WHERE user_id = ?")
                .params(next, Json.write(answers), done ? "COMPLETED" : "IN_PROGRESS", level, done ? Times.ts(clock.instant()) : null, userId).update();
        ObjectNode out = state(userId);
        ObjectNode fb = out.putObject("lastResult");
        fb.put("correct", correct);
        fb.set("explanation", expected.get("explanation"));
        return out;
    }

    /** Nível: média ponderada pela dificuldade dos acertos. */
    static String level(ArrayNode answers) {
        double got = 0, total = 0;
        for (JsonNode a : answers) { int d = a.path("difficulty").asInt(1); total += d; if (a.path("correct").asBoolean()) got += d; }
        double ratio = total == 0 ? 0 : got / total;
        return ratio >= 0.75 ? "advanced" : ratio >= 0.4 ? "intermediate" : "beginner";
    }

    private JsonNode nextQuestion(ArrayNode answers, int difficulty) {
        Set<String> used = new HashSet<>();
        answers.forEach(a -> used.add(a.path("id").asText()));
        if (answers.size() >= LENGTH) return null;
        List<JsonNode> qs = new ArrayList<>();
        bank().path("questions").forEach(qs::add);
        for (int delta : new int[]{0, -1, 1, -2, 2}) {
            int d = difficulty + delta;
            for (JsonNode q : qs) if (q.path("difficulty").asInt() == d && !used.contains(q.path("id").asText())) return q;
        }
        return null;
    }

    private Optional<Map<String, Object>> row(String userId) {
        return db.sql("SELECT * FROM diagnostic_states WHERE user_id = ?").param(userId).query().listOfRows().stream().findFirst();
    }
}
