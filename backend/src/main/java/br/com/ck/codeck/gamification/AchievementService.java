package br.com.ck.codeck.gamification;

import br.com.ck.codeck.common.Times;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Conquistas: primeira aula, competências, missões, desafios, conclusão, evolução, dedicação e marcos de ofensiva. */
@Service
public class AchievementService {
    public static final List<String> CODES = List.of("first_lesson", "first_mission", "first_challenge", "competency_mastered",
            "course_completed", "certificate", "reviews_10", "dedication_50", "dedication_200", "streak_7", "streak_30", "streak_100", "streak_365");

    private final JdbcClient db;
    private final Clock clock;

    public AchievementService(JdbcClient db, Clock clock) { this.db = db; this.clock = clock; }

    /** Avalia regras e concede as conquistas novas. Idempotente (chave learner_id + code). */
    public List<String> evaluate(String learnerId, int bestStreak) {
        Map<String, Boolean> rules = new LinkedHashMap<>();
        rules.put("first_lesson", count("SELECT COUNT(*) FROM lesson_progress WHERE learner_id = ? AND completed = TRUE", learnerId) >= 1);
        rules.put("first_mission", count("SELECT COUNT(*) FROM lesson_progress WHERE learner_id = ? AND completed = TRUE AND completed_via = 'mission'", learnerId) >= 1);
        rules.put("first_challenge", count("SELECT COUNT(*) FROM lesson_progress WHERE learner_id = ? AND completed = TRUE AND completed_via = 'challenge'", learnerId) >= 1);
        rules.put("competency_mastered", count("SELECT COUNT(*) FROM mastery WHERE learner_id = ? AND confidence >= 0.8 AND correct_count >= 5", learnerId) >= 1);
        rules.put("course_completed", count("SELECT COUNT(*) FROM lesson_progress WHERE learner_id = ? AND completed = TRUE AND completed_via = 'final'", learnerId) >= 1);
        rules.put("certificate", count("SELECT COUNT(*) FROM certificates c JOIN users u ON u.id = c.user_id WHERE u.learner_id = ? AND c.revoked_at IS NULL", learnerId) >= 1);
        rules.put("reviews_10", count("SELECT COUNT(*) FROM attempts WHERE learner_id = ? AND mode = 'review' AND correct = TRUE", learnerId) >= 10);
        int attempts = count("SELECT COUNT(*) FROM attempts WHERE learner_id = ?", learnerId);
        rules.put("dedication_50", attempts >= 50);
        rules.put("dedication_200", attempts >= 200);
        rules.put("streak_7", bestStreak >= 7);
        rules.put("streak_30", bestStreak >= 30);
        rules.put("streak_100", bestStreak >= 100);
        rules.put("streak_365", bestStreak >= 365);
        List<String> owned = list(learnerId).stream().map(m -> (String) m.get("code")).toList();
        List<String> awarded = new ArrayList<>();
        Instant now = clock.instant();
        rules.forEach((code, ok) -> {
            if (ok && !owned.contains(code)) {
                try {
                    db.sql("INSERT INTO achievements (learner_id, code, awarded_at) VALUES (?, ?, ?)").params(learnerId, code, Times.ts(now)).update();
                    awarded.add(code);
                } catch (DuplicateKeyException ignored) { }
            }
        });
        return awarded;
    }

    public List<Map<String, Object>> list(String learnerId) {
        return db.sql("SELECT code, awarded_at FROM achievements WHERE learner_id = ? ORDER BY awarded_at, code").param(learnerId).query().listOfRows();
    }

    public boolean has(String learnerId, String code) {
        return count2("SELECT COUNT(*) FROM achievements WHERE learner_id = ? AND code = ?", learnerId, code) > 0;
    }

    private int count(String sql, String learnerId) { return db.sql(sql).param(learnerId).query(Integer.class).single(); }
    private int count2(String sql, String a, String b) { return db.sql(sql).params(a, b).query(Integer.class).single(); }
}
