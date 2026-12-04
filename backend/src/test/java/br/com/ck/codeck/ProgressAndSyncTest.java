package br.com.ck.codeck;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.support.Answers;
import br.com.ck.codeck.support.Client;
import br.com.ck.codeck.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class ProgressAndSyncTest extends IntegrationTest {
    static final JsonNode HTML = Answers.course("html");
    static final List<JsonNode> LESSONS = Answers.lessons(HTML);

    static String ev() { return "ev-" + UUID.randomUUID().toString().replace("-", ""); }

    Client.Res attempt(Client c, String lessonId, JsonNode ex, JsonNode answer, String eventId, String sessionId) {
        Map<String, Object> body = new HashMap<>();
        body.put("clientEventId", eventId);
        body.put("exerciseId", ex.path("id").asText());
        body.put("answer", answer);
        if (sessionId != null) body.put("sessionId", sessionId);
        return c.post("/api/lessons/" + lessonId + "/attempts", body);
    }

    JsonNode completeLesson(Client c, JsonNode lesson) {
        JsonNode last = null;
        for (JsonNode ex : lesson.path("exercises")) last = attempt(c, lesson.path("id").asText(), ex, Answers.correct(ex), ev(), null).json();
        return last;
    }

    @Test
    void erroNaoConcluiAcertoConcluiRepeticaoNaoDuplica() {
        Client c = signedUp(uniqueEmail());
        JsonNode lesson = LESSONS.get(0);
        JsonNode ex0 = lesson.path("exercises").get(0);
        JsonNode wrong = attempt(c, "html-estrutura", ex0, Answers.wrong(ex0), ev(), null).json();
        assertThat(wrong.path("correct").asBoolean()).isFalse();
        assertThat(wrong.path("lesson").path("completed").asBoolean()).isFalse();
        JsonNode done = completeLesson(c, lesson);
        assertThat(done.path("lesson").path("completed").asBoolean()).isTrue();
        assertThat(done.path("lesson").path("newlyCompleted").asBoolean()).isTrue();
        assertThat(done.path("xpAwarded").asInt()).isEqualTo(15);
        assertThat(done.path("totalXp").asInt()).isEqualTo(15);
        JsonNode redo = completeLesson(c, lesson);
        assertThat(redo.path("lesson").path("completed").asBoolean()).isTrue();
        assertThat(redo.path("xpAwarded").asInt()).isZero();
        assertThat(redo.path("totalXp").asInt()).isEqualTo(15);
        assertThat(c.get("/api/me/rewards").json().path("achievements").toString()).contains("first_lesson");
    }

    @Test
    void mesmoEventoReenviadoDevolveMesmoResultadoSemDuplicar() {
        Client c = signedUp(uniqueEmail());
        JsonNode lesson = LESSONS.get(0);
        JsonNode ex = lesson.path("exercises").get(0);
        String id = ev();
        JsonNode first = attempt(c, "html-estrutura", ex, Answers.correct(ex), id, null).json();
        JsonNode again = attempt(c, "html-estrutura", ex, Answers.wrong(ex), id, null).json();
        assertThat(again.path("replayed").asBoolean()).isTrue();
        assertThat(again.path("correct").asBoolean()).isEqualTo(first.path("correct").asBoolean());
        String learner = c.get("/api/auth/me").json().path("id").asText();
        int n = db.sql("SELECT COUNT(*) FROM attempts a JOIN users u ON u.learner_id = a.learner_id WHERE u.id = ? AND a.client_event_id = ?").params(learner, id).query(Integer.class).single();
        assertThat(n).isEqualTo(1);
    }

    @Test
    void aulaBloqueadaAteConcluirAnterior() {
        Client c = signedUp(uniqueEmail());
        String third = LESSONS.get(2).path("id").asText();
        Client.Res r = c.get("/api/lessons/" + third);
        assertThat(r.status()).isEqualTo(403);
        assertThat(r.json().path("error").asText()).isEqualTo("lesson_locked");
    }

    @Test
    void desafioDeModuloExigeNotaMinimaELiberaOModulo() {
        Client c = signedUp(uniqueEmail());
        JsonNode challenge = HTML.path("modules").get(0).path("challenge");
        String chId = challenge.path("id").asText();
        String s1 = ev();
        JsonNode last = null;
        for (JsonNode ex : challenge.path("exercises")) last = attempt(c, chId, ex, Answers.wrong(ex), ev(), s1).json();
        assertThat(last.path("lesson").path("passed").asBoolean()).isFalse();
        String s2 = ev();
        for (JsonNode ex : challenge.path("exercises")) last = attempt(c, chId, ex, Answers.correct(ex), ev(), s2).json();
        assertThat(last.path("lesson").path("passed").asBoolean()).isTrue();
        assertThat(last.path("xpAwarded").asInt()).isEqualTo(25);
        assertThat(c.get("/api/lessons/" + LESSONS.get(2).path("id").asText()).status()).isEqualTo(200);
        String m2first = HTML.path("modules").get(1).path("units").get(0).path("lessons").get(0).path("id").asText();
        assertThat(c.get("/api/lessons/" + m2first).status()).isEqualTo(200);
    }

    @Test
    void progressoAnonimoEAdotadoUmaVezSemMoverParaOutraConta() {
        Client anon = client();
        JsonNode ex = LESSONS.get(0).path("exercises").get(0);
        assertThat(attempt(anon, "html-estrutura", ex, Answers.correct(ex), ev(), null).status()).isEqualTo(200);
        String anonId = anon.cookie("codeck_learner");
        assertThat(anonId).isNotBlank();
        String email = uniqueEmail();
        assertThat(anon.post("/api/auth/register", registration(email)).status()).isEqualTo(202);
        anon.post("/api/auth/verify-email", Map.of("token", lastToken(email)));
        assertThat(anon.get("/api/lessons/html-estrutura").json().path("solvedExercises").toString()).contains(ex.path("id").asText());
        Client other = client();
        other.setCookie("codeck_learner", anonId);
        String email2 = uniqueEmail();
        other.post("/api/auth/register", registration(email2));
        other.post("/api/auth/verify-email", Map.of("token", lastToken(email2)));
        assertThat(other.get("/api/lessons/html-estrutura").json().path("solvedExercises").size()).isZero();
        Client reuse = client();
        reuse.setCookie("codeck_learner", anonId);
        assertThat(reuse.get("/api/lessons/html-estrutura").json().path("solvedExercises").size()).isZero();
    }

    @Test
    void sincronizacaoEmLoteConvergeComReenvioOrdemTrocadaEDoisDispositivos() {
        String email = uniqueEmail();
        Client phone = signedUp(email);
        Client laptop = login(email, "senha-muito-boa-1");
        String accountId = phone.get("/api/auth/me").json().path("id").asText();
        JsonNode lesson = LESSONS.get(0);
        List<Map<String, Object>> events = new ArrayList<>();
        Instant base = Instant.now().minus(1, ChronoUnit.DAYS);
        int i = 0;
        for (JsonNode ex : lesson.path("exercises")) {
            Map<String, Object> e = new HashMap<>();
            e.put("type", "attempt"); e.put("clientEventId", ev()); e.put("courseId", "html"); e.put("courseVersion", 1);
            e.put("lessonId", "html-estrutura"); e.put("exerciseId", ex.path("id").asText()); e.put("answer", Answers.correct(ex));
            e.put("occurredAt", base.plusSeconds(60L * i++).toString()); e.put("timezone", "America/Sao_Paulo");
            events.add(e);
        }
        List<Map<String, Object>> reversed = new ArrayList<>(events);
        java.util.Collections.reverse(reversed);
        JsonNode r1 = phone.post("/api/sync", Map.of("accountId", accountId, "events", reversed)).json();
        assertThat(r1.path("results").size()).isEqualTo(events.size());
        r1.path("results").forEach(r -> assertThat(r.path("ok").asBoolean()).isTrue());
        List<Map<String, Object>> dup = new ArrayList<>(events);
        dup.addAll(events);
        JsonNode r2 = laptop.post("/api/sync", Map.of("accountId", accountId, "events", dup)).json();
        r2.path("results").forEach(r -> assertThat(r.path("result").path("replayed").asBoolean()).isTrue());
        JsonNode rewards = laptop.get("/api/me/rewards").json();
        assertThat(rewards.path("totalXp").asInt()).isEqualTo(15);
        int attempts = db.sql("SELECT COUNT(*) FROM attempts a JOIN users u ON u.learner_id = a.learner_id WHERE u.id = ?").param(accountId).query(Integer.class).single();
        assertThat(attempts).isEqualTo(events.size());
        int days = db.sql("SELECT COUNT(*) FROM activity_days a JOIN users u ON u.learner_id = a.learner_id WHERE u.id = ?").param(accountId).query(Integer.class).single();
        assertThat(days).isEqualTo(1);
        Client intruder = signedUp(uniqueEmail());
        assertThat(intruder.post("/api/sync", Map.of("accountId", accountId, "events", events)).status()).isEqualTo(403);
    }

    @Test
    void recomendacaoDeterministicaComMotivo() {
        Client c = signedUp(uniqueEmail());
        JsonNode ex0 = LESSONS.get(0).path("exercises").get(0);
        attempt(c, "html-estrutura", ex0, Answers.wrong(ex0), ev(), null);
        JsonNode a = c.get("/api/recommendation").json();
        JsonNode b = c.get("/api/recommendation").json();
        assertThat(a).isEqualTo(b);
        assertThat(a.path("type").asText()).isEqualTo("lesson");
        assertThat(a.path("reason").asText()).isEqualTo("in_progress");
        completeLesson(c, LESSONS.get(0));
        assertThat(c.get("/api/recommendation").json().path("reason").asText()).isEqualTo("next");
        db.sql("UPDATE review_items SET due_at = TIMESTAMP '2020-01-01 00:00:00'").update();
        JsonNode rec = c.get("/api/recommendation").json();
        assertThat(rec.path("type").asText()).isEqualTo("review");
        assertThat(c.get("/api/lessons/html-estrutura").json().path("completed").asBoolean()).isTrue();
    }

    @Test
    void exercicioJaVistoNaoVoltaNoPraticarECorrecaoApareceNoPrimeiroErro() {
        Client c = signedUp(uniqueEmail());
        JsonNode lesson = LESSONS.get(0);
        JsonNode ex0 = lesson.path("exercises").get(0);
        JsonNode wrong = attempt(c, "html-estrutura", ex0, Answers.wrong(ex0), ev(), null).json();
        assertThat(wrong.has("solution")).isTrue();
        assertThat(c.get("/api/lessons/html-estrutura").json().path("seenExercises").toString()).contains(ex0.path("id").asText());
        completeLesson(c, lesson);
        java.util.Set<String> seen = new java.util.HashSet<>();
        lesson.path("exercises").forEach(e -> seen.add(e.path("id").asText()));
        for (String mode : List.of("train", "review", "debug")) {
            JsonNode session = c.post("/api/practice/sessions", Map.of("mode", mode, "minutes", 15, "courseId", "html")).json();
            for (JsonNode it : session.path("items")) {
                String id = it.path("exercise").path("id").asText();
                assertThat(seen).as(mode + " repetiu " + id).doesNotContain(id);
                JsonNode ex = findExercise(lesson, id);
                if (ex != null) c.post("/api/practice/sessions/" + session.path("id").asText() + "/attempts", Map.of("clientEventId", ev(), "courseId", "html", "exerciseId", id, "answer", Answers.correct(ex)));
                seen.add(id);
            }
        }
    }

    @Test
    void revisaoUsaQuestoesEquivalentesESessaoDaXpUmaVez() {
        Client c = signedUp(uniqueEmail());
        JsonNode lesson = LESSONS.get(0);
        for (JsonNode ex : lesson.path("exercises")) attempt(c, "html-estrutura", ex, Answers.wrong(ex), ev(), null);
        JsonNode session = c.post("/api/practice/sessions", Map.of("mode", "review", "minutes", 5)).json();
        assertThat(session.path("items").size()).isGreaterThan(0);
        String sid = session.path("id").asText();
        JsonNode item = session.path("items").get(0);
        String exId = item.path("exercise").path("id").asText();
        JsonNode original = findExercise(lesson, exId);
        for (JsonNode it : session.path("items")) {
            JsonNode ex = findExercise(lesson, it.path("exercise").path("id").asText());
            c.post("/api/practice/sessions/" + sid + "/attempts", Map.of("clientEventId", ev(), "courseId", "html", "exerciseId", ex.path("id").asText(), "answer", Answers.correct(ex)));
        }
        assertThat(original).isNotNull();
        JsonNode done = c.post("/api/practice/sessions/" + sid + "/complete", Map.of("clientEventId", "complete-" + sid)).json();
        assertThat(done.path("valid").asBoolean()).isTrue();
        assertThat(done.path("xpAwarded").asInt()).isEqualTo(10);
        JsonNode again = c.post("/api/practice/sessions/" + sid + "/complete", Map.of("clientEventId", "complete2-" + sid)).json();
        assertThat(again.path("xpAwarded").asInt()).isZero();
    }

    static JsonNode findExercise(JsonNode lesson, String id) {
        for (JsonNode ex : lesson.path("exercises")) {
            if (ex.path("id").asText().equals(id)) return ex;
            for (JsonNode v : ex.path("variants")) if (v.path("id").asText().equals(id)) return v;
        }
        return null;
    }

    @Test
    void certificadoExigeAvaliacaoFinalAprovada() {
        Client c = signedUp(uniqueEmail());
        Client.Res r = c.post("/api/me/certificates", Map.of("courseId", "html"));
        assertThat(r.status()).isEqualTo(422);
        assertThat(r.json().path("details").toString()).contains("final_assessment");
        assertThat(client().get("/api/public/certificates/CK-AAAA-BBBB-CCCC").status()).isEqualTo(404);
    }

    @Test
    void codigoComExecutorIndisponivelOfereceAlternativaSemContarErro() {
        JsonNode java = Answers.course("java");
        JsonNode codeEx = null;
        String lessonId = null;
        for (JsonNode l : Answers.lessons(java)) {
            for (JsonNode ex : l.path("exercises")) if ("code".equals(ex.path("type").asText()) && codeEx == null) { codeEx = ex; lessonId = l.path("id").asText(); }
        }
        assertThat(codeEx).isNotNull();
        Client c = signedUp(uniqueEmail());
        JsonNode r = attemptIgnoringLock(c, java, lessonId, codeEx);
        assertThat(r.path("status").asText()).isEqualTo("EXEC_UNAVAILABLE");
        assertThat(r.path("alternative").path("id").asText()).isEqualTo(codeEx.path("alternative").path("id").asText());
        assertThat(r.has("lesson")).isFalse();
    }

    private JsonNode attemptIgnoringLock(Client c, JsonNode course, String lessonId, JsonNode ex) {
        String learner = db.sql("SELECT learner_id FROM users WHERE id = ?").param(c.get("/api/auth/me").json().path("id").asText()).query(String.class).single();
        for (JsonNode l : Answers.lessons(course)) {
            if (l.path("id").asText().equals(lessonId)) break;
            db.sql("INSERT INTO lesson_progress (learner_id, lesson_id, course_id, status, completed, attempt_count) VALUES (?, ?, ?, 'COMPLETED', TRUE, 1)")
                    .params(learner, l.path("id").asText(), course.path("id").asText()).update();
        }
        return attempt(c, lessonId, ex, Json.MAPPER.getNodeFactory().textNode("public class Main { public static void main(String[] a) {} }"), ev(), null).json();
    }
}
