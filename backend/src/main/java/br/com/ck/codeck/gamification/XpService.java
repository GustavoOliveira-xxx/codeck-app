package br.com.ck.codeck.gamification;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * XP global por atividade educacional válida. Cada concessão tem uma chave idempotente (ex.: lesson:html-estrutura,
 * session:&lt;id&gt;); a restrição única (learner_id, event_key) impede XP em dobro em reenvios online ou offline.
 */
@Service
public class XpService {
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;
    private final CodeckProperties.Xp table;

    public XpService(JdbcClient db, Clock clock, CodeckProperties props, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock; this.table = props.xp();
    }

    public int amountFor(String reason) {
        return switch (reason) {
            case "lesson" -> table.lesson();
            case "review" -> table.review();
            case "train" -> table.train();
            case "debug" -> table.debug();
            case "challenge" -> table.challenge();
            case "mission" -> table.mission();
            case "final" -> table.finalAssessment();
            default -> 0;
        };
    }

    /** @return XP concedido agora (0 se a chave já existia). */
    public int award(String learnerId, String eventKey, String reason, String ref, Instant occurredAt) {
        int amount = amountFor(reason);
        if (amount <= 0) return 0;
        Integer exists = db.sql("SELECT COUNT(*) FROM xp_events WHERE learner_id = ? AND event_key = ?").params(learnerId, eventKey).query(Integer.class).single();
        if (exists > 0) return 0;
        try {
            savepoints.isolate(() -> db.sql("INSERT INTO xp_events (id, learner_id, event_key, amount, reason, ref, occurred_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                    .params(Ids.uuid(), learnerId, eventKey, amount, reason, ref, Times.ts(occurredAt), Times.ts(clock.instant())).update());
            return amount;
        } catch (DuplicateKeyException e) {
            return 0;
        }
    }

    public int total(String learnerId) {
        return db.sql("SELECT COALESCE(SUM(amount), 0) FROM xp_events WHERE learner_id = ?").param(learnerId).query(Integer.class).single();
    }

    public List<Map<String, Object>> recent(String learnerId, int limit) {
        return db.sql("SELECT amount, reason, ref, occurred_at FROM xp_events WHERE learner_id = ? ORDER BY occurred_at DESC LIMIT ?")
                .params(learnerId, limit).query().listOfRows();
    }
}
