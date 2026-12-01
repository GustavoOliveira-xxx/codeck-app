package br.com.ck.codeck;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.study.AttemptService;
import br.com.ck.codeck.support.Answers;
import br.com.ck.codeck.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Chave duplicada dentro de uma transação. No PostgreSQL, um erro sem savepoint aborta a transação inteira; estes testes
 * rodam no H2 por padrão e também contra PostgreSQL e TiDB (CI), com o mesmo resultado esperado.
 */
class DuplicateInTransactionTest extends IntegrationTest {
    @Autowired Savepoints savepoints;
    @Autowired PlatformTransactionManager tm;
    @Autowired AttemptService attempts;

    private void insertXp(String learner, String key) {
        Timestamp now = Timestamp.from(Instant.now());
        db.sql("INSERT INTO xp_events (id, learner_id, event_key, amount, reason, ref, occurred_at, created_at) VALUES (?, ?, ?, 1, 'lesson', NULL, ?, ?)")
                .params(UUID.randomUUID().toString(), learner, key, now, now).update();
    }

    @Test
    void duplicataIsoladaNaoInvalidaATransacao() {
        String learner = "dup-" + UUID.randomUUID();
        new TransactionTemplate(tm).executeWithoutResult(s -> {
            insertXp(learner, "a");
            assertThatThrownBy(() -> savepoints.isolate(() -> { insertXp(learner, "a"); return null; }))
                    .isInstanceOf(DuplicateKeyException.class);
            // A transação continua utilizável: consulta e grava depois da duplicata e confirma no fim.
            assertThat(db.sql("SELECT COUNT(*) FROM xp_events WHERE learner_id = ?").param(learner).query(Integer.class).single()).isEqualTo(1);
            insertXp(learner, "b");
        });
        assertThat(db.sql("SELECT COUNT(*) FROM xp_events WHERE learner_id = ?").param(learner).query(Integer.class).single()).isEqualTo(2);
    }

    @Test
    void mesmaTentativaEnviadaAoMesmoTempoGravaUmaVez() throws Exception {
        String email = uniqueEmail();
        var c = signedUp(email);
        String learner = db.sql("SELECT learner_id FROM users WHERE email = ?").param(email).query(String.class).single();
        JsonNode ex = Answers.lessons(Answers.course("html")).get(0).path("exercises").get(0);
        assertThat(c.get("/api/lessons/html-estrutura").status()).isEqualTo(200);
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            for (int round = 0; round < 5; round++) {
                String eventId = "ev-par-" + round + "-" + UUID.randomUUID().toString().substring(0, 8);
                var cmd = new AttemptService.AttemptCommand(eventId, "html", null, "html-estrutura", ex.path("id").asText(), Answers.correct(ex),
                        "lesson", null, 0, 1000, null, "America/Sao_Paulo", false);
                CountDownLatch go = new CountDownLatch(1);
                List<Future<JsonNode>> fs = new ArrayList<>();
                for (int i = 0; i < 4; i++) fs.add(pool.submit(() -> { go.await(); return attempts.submit(learner, cmd); }));
                go.countDown();
                int ok = 0;
                for (Future<JsonNode> f : fs) {
                    try {
                        assertThat(f.get().path("clientEventId").asText()).isEqualTo(eventId);
                        ok++;
                    } catch (java.util.concurrent.ExecutionException e) {
                        // Única recusa aceitável: o envio paralelo ainda não confirmado pede reenvio (409), nunca erro interno.
                        assertThat(e.getCause()).isInstanceOf(ApiException.class);
                        assertThat(((ApiException) e.getCause()).status().value()).isEqualTo(409);
                    }
                }
                assertThat(ok).isPositive();
                assertThat(db.sql("SELECT COUNT(*) FROM attempts WHERE learner_id = ? AND client_event_id = ?").params(learner, eventId)
                        .query(Integer.class).single()).isEqualTo(1);
            }
        } finally {
            pool.shutdownNow();
        }
        assertThat(db.sql("SELECT COUNT(*) FROM xp_events WHERE learner_id = ? AND reason = 'lesson'").param(learner).query(Integer.class).single()).isLessThanOrEqualTo(1);
    }
}
