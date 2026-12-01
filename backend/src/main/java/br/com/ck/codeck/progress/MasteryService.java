package br.com.ck.codeck.progress;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.Times;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Confiança de domínio por competência, separada do progresso visível. Acertos aumentam, erros reduzem,
 * dicas moderam o ganho (sinal de autonomia, sem desconto de recompensa) e a confiança decai com o tempo sem prática
 * (meia-vida de 30 dias), preservando histórico e conquistas. Tempo de resposta não entra no cálculo.
 */
@Service
public class MasteryService {
    public static final double HALF_LIFE_DAYS = 30;
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;

    public MasteryService(JdbcClient db, Clock clock, Savepoints savepoints) { this.db = db; this.clock = clock; this.savepoints = savepoints; }

    public record Mastery(String competencyId, String courseId, int correct, int wrong, int hints, double confidence, double effective, Instant lastPracticedAt) {}

    public void record(String learnerId, String courseId, String competencyId, boolean correct, int hintsUsed, Instant at) {
        if (competencyId == null || competencyId.isBlank()) return;
        Double conf = db.sql("SELECT confidence FROM mastery WHERE learner_id = ? AND competency_id = ?").params(learnerId, competencyId).query(Double.class).optional().orElse(null);
        if (conf == null) {
            try {
                savepoints.isolate(() -> db.sql("INSERT INTO mastery (learner_id, competency_id, course_id, correct_count, wrong_count, hint_count, confidence, last_practiced_at) VALUES (?, ?, ?, 0, 0, 0, 0, ?)")
                        .params(learnerId, competencyId, courseId, Times.ts(at)).update());
            } catch (org.springframework.dao.DuplicateKeyException ignored) { }
            conf = 0.0;
        }
        double next = update(conf, correct, hintsUsed > 0);
        db.sql("UPDATE mastery SET correct_count = correct_count + ?, wrong_count = wrong_count + ?, hint_count = hint_count + ?, confidence = ?, last_practiced_at = ? WHERE learner_id = ? AND competency_id = ?")
                .params(correct ? 1 : 0, correct ? 0 : 1, hintsUsed > 0 ? 1 : 0, next, Times.ts(at), learnerId, competencyId).update();
    }

    public static double update(double conf, boolean correct, boolean usedHint) {
        if (correct) return Math.min(1.0, conf + (1 - conf) * (usedHint ? 0.15 : 0.3));
        return Math.max(0.0, conf * 0.7);
    }

    public static double decay(double conf, Instant last, Instant now) {
        if (last == null) return conf;
        double days = Math.max(0, Duration.between(last, now).toHours() / 24.0);
        return conf * Math.pow(0.5, days / HALF_LIFE_DAYS);
    }

    public List<Mastery> list(String learnerId) {
        Instant now = clock.instant();
        return db.sql("SELECT * FROM mastery WHERE learner_id = ? ORDER BY competency_id").param(learnerId)
                .query((rs, i) -> {
                    Instant last = Times.instant(rs.getTimestamp("last_practiced_at"));
                    double c = rs.getDouble("confidence");
                    return new Mastery(rs.getString("competency_id"), rs.getString("course_id"), rs.getInt("correct_count"), rs.getInt("wrong_count"),
                            rs.getInt("hint_count"), c, decay(c, last, now), last);
                }).list();
    }

    public Map<String, Double> effectiveByCompetency(String learnerId) {
        Map<String, Double> m = new java.util.HashMap<>();
        list(learnerId).forEach(x -> m.put(x.competencyId(), x.effective()));
        return m;
    }
}
