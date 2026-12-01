package br.com.ck.codeck.gamification;

import br.com.ck.codeck.common.Savepoints;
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

    private final Savepoints savepoints;
    private final Clock clock;

    public AchievementService(JdbcClient db, Clock clock, Savepoints savepoints) { this.db = db; this.clock = clock; this.savepoints = savepoints; }

    /** Avalia regras e concede as conquistas novas. Idempotente (chave learner_id + code). */
    public List<String> evaluate(String learnerId, int bestStreak) {
        Map<String, Boolean> rules = new LinkedHashMap<>();
        var stats = db.sql("""
                SELECT lessons.*, practice.*,
                       EXISTS (SELECT 1 FROM mastery WHERE learner_id = :learner AND confidence >= 0.8 AND correct_count >= 5) AS mastered,
                       EXISTS (SELECT 1 FROM certificates c JOIN users u ON u.id = c.user_id
                               WHERE u.learner_id = :learner AND c.revoked_at IS NULL) AS certified
                FROM (SELECT COUNT(*) AS finished,
                             COUNT(CASE WHEN completed_via = 'mission' THEN 1 END) AS missions,
                             COUNT(CASE WHEN completed_via = 'challenge' THEN 1 END) AS challenges,
                             COUNT(CASE WHEN completed_via = 'final' THEN 1 END) AS finals
                      FROM lesson_progress WHERE learner_id = :learner AND completed = TRUE) lessons
                CROSS JOIN (SELECT COUNT(*) AS attempts,
                                   COUNT(CASE WHEN mode = 'review' AND correct = TRUE THEN 1 END) AS reviews
                            FROM attempts WHERE learner_id = :learner) practice
                """).param("learner", learnerId).query((rs, i) -> new AchievementStats(
                        rs.getLong("finished"), rs.getLong("missions"), rs.getLong("challenges"), rs.getLong("finals"),
                        rs.getBoolean("mastered"), rs.getBoolean("certified"), rs.getLong("reviews"), rs.getLong("attempts"))).single();
        rules.put("first_lesson", stats.finished() > 0);
        rules.put("first_mission", stats.missions() > 0);
        rules.put("first_challenge", stats.challenges() > 0);
        rules.put("competency_mastered", stats.mastered());
        rules.put("course_completed", stats.finals() > 0);
        rules.put("certificate", stats.certified());
        rules.put("reviews_10", stats.reviews() >= 10);
        long attempts = stats.attempts();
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
                    savepoints.isolate(() -> db.sql("INSERT INTO achievements (learner_id, code, awarded_at) VALUES (?, ?, ?)").params(learnerId, code, Times.ts(now)).update());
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

    private record AchievementStats(long finished, long missions, long challenges, long finals, boolean mastered,
                                    boolean certified, long reviews, long attempts) {}
    private int count2(String sql, String a, String b) { return db.sql(sql).params(a, b).query(Integer.class).single(); }
}
