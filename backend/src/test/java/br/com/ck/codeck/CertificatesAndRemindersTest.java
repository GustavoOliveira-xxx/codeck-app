package br.com.ck.codeck;

import br.com.ck.codeck.support.Answers;
import br.com.ck.codeck.support.Client;
import br.com.ck.codeck.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class CertificatesAndRemindersTest extends IntegrationTest {

    @Test
    void certificadoEmitidoAposAvaliacaoFinalComVerificacaoPublicaMinima() {
        String email = uniqueEmail();
        Client c = signedUp(email);
        JsonNode git = Answers.course("git");
        String learner = db.sql("SELECT learner_id FROM users WHERE email = ?").param(email).query(String.class).single();
        // Atividades obrigatórias concluídas (atalho de teste); a avaliação final é feita pela API.
        for (JsonNode l : Answers.lessons(git)) {
            db.sql("INSERT INTO lesson_progress (learner_id, lesson_id, course_id, status, completed, attempt_count) VALUES (?, ?, 'git', 'COMPLETED', TRUE, 1)")
                    .params(learner, l.path("id").asText()).update();
        }
        JsonNode fin = git.path("finalAssessment");
        String session = "ev-" + UUID.randomUUID().toString().replace("-", "");
        JsonNode last = null;
        for (JsonNode ex : fin.path("exercises")) {
            Map<String, Object> body = new HashMap<>();
            body.put("clientEventId", "ev-" + UUID.randomUUID().toString().replace("-", ""));
            body.put("exerciseId", ex.path("id").asText());
            body.put("answer", Answers.correct(ex));
            body.put("sessionId", session);
            last = c.post("/api/lessons/" + fin.path("id").asText() + "/attempts", body).json();
        }
        assertThat(last.path("lesson").path("passed").asBoolean()).isTrue();
        assertThat(last.path("xpAwarded").asInt()).isEqualTo(40);
        JsonNode cert = c.post("/api/me/certificates", Map.of("courseId", "git", "publicFields", List.of("name"))).json();
        String code = cert.path("code").asText();
        assertThat(code).matches("CK-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}");
        JsonNode pub = client().get("/api/public/certificates/" + code).json();
        assertThat(pub.path("valid").asBoolean()).isTrue();
        assertThat(pub.path("nature").asText()).isEqualTo("educational");
        assertThat(pub.path("studentName").asText()).isEqualTo("Teste");
        assertThat(pub.has("score")).isFalse();
        assertThat(pub.toString()).doesNotContain(email);
        // O estudante escolhe ocultar o nome.
        c.put("/api/me/certificates/" + code + "/public-fields", Map.of("publicFields", List.of()));
        assertThat(client().get("/api/public/certificates/" + code).json().has("studentName")).isFalse();
        // Compartilhamento revogável com conteúdo mínimo.
        String share = c.post("/api/me/shares", Map.of("kind", "certificate", "ref", code, "showName", false)).json().path("id").asText();
        assertThat(client().get("/api/public/shares/" + share).status()).isEqualTo(200);
        assertThat(c.delete("/api/me/shares/" + share).status()).isEqualTo(204);
        assertThat(client().get("/api/public/shares/" + share).status()).isEqualTo(404);
        assertThat(c.get("/api/me/rewards").json().path("achievements").toString()).contains("certificate", "course_completed");
    }

    @Test
    void lembretesRespeitamPreferenciasHorarioSilenciosoEDeduplicacao() {
        Client c = signedUp(uniqueEmail());
        JsonNode prefs = c.get("/api/me/preferences").json();
        Map<String, Object> p = new HashMap<>();
        prefs.fields().forEachRemaining(e -> p.put(e.getKey(), e.getValue().isBoolean() ? e.getValue().asBoolean() : e.getValue().asText()));
        // Horário silencioso cobrindo o dia todo: nada é criado.
        p.put("timezone", "UTC"); p.put("reminderTime", "00:00"); p.put("quietStart", "00:00"); p.put("quietEnd", "23:59");
        c.put("/api/me/preferences", p);
        assertThat(c.post("/api/notifications/check", null).json().path("items").size()).isZero();
        // Sem horário silencioso: um lembrete de estudo por dia, sem duplicar.
        String now = LocalTime.now(java.time.ZoneOffset.UTC).plusMinutes(1).withSecond(0).withNano(0).toString();
        p.put("quietStart", now); p.put("quietEnd", now);
        c.put("/api/me/preferences", p);
        JsonNode first = c.post("/api/notifications/check", null).json();
        JsonNode second = c.post("/api/notifications/check", null).json();
        assertThat(first.path("items").toString()).contains("\"kind\":\"study\"");
        assertThat(second.path("items").size()).isEqualTo(first.path("items").size());
        // Preferência desligada não gera novos tipos.
        p.put("notifStudy", false);
        assertThat(c.put("/api/me/preferences", p).json().path("notifStudy").asBoolean()).isFalse();
        assertThat(c.put("/api/me/preferences", Map.of("timezone", "Lua/Base")).status()).isEqualTo(400);
    }
}
