package br.com.ck.codeck.progress;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.content.CourseIndex;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
public class ReviewService {
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;
    private final List<Integer> intervals;

    public ReviewService(JdbcClient db, Clock clock, CodeckProperties props, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock;
        this.intervals = props.review().intervalsDays() == null || props.review().intervalsDays().isEmpty() ? List.of(1, 3, 7, 14) : props.review().intervalsDays();
    }

    public record ReviewItem(String exerciseId, String courseId, String competencyId, int intervalIndex, Instant dueAt, boolean lastCorrect, int errorCount) {}

    public Duration interval(int index) {
        if (index < intervals.size()) return Duration.ofDays(intervals.get(index));
        long last = intervals.get(intervals.size() - 1);
        long days = Math.min(60, last << Math.min(4, index - intervals.size() + 1));
        return Duration.ofDays(days);
    }

    public void onAttempt(String learnerId, CourseIndex.ExerciseRef ex, boolean correct, boolean reviewMode, Instant at) {
        if ("alternative".equals(ex.role())) return;
        String key = "variant".equals(ex.role()) ? ex.parentId() : ex.id();
        ReviewItem item = find(learnerId, key);
        Instant now = clock.instant();
        Instant base = at.isAfter(now) ? now : at;
        if (item == null) {
            int idx = 0;
            Instant due = correct ? base.plus(interval(0)) : base;
            try {
                savepoints.isolate(() -> db.sql("INSERT INTO review_items (learner_id, exercise_id, course_id, competency_id, interval_index, due_at, last_correct, error_count, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
                        .params(learnerId, key, ex.courseId(), ex.competency(), idx, Times.ts(due), correct, correct ? 0 : 1, Times.ts(now)).update());
            } catch (org.springframework.dao.DuplicateKeyException ignored) { }
            return;
        }
        if (correct) {
            if (!reviewMode && item.lastCorrect()) return;
            int next = reviewMode || !item.lastCorrect() ? (item.lastCorrect() ? item.intervalIndex() + 1 : item.intervalIndex()) : item.intervalIndex();
            db.sql("UPDATE review_items SET interval_index = ?, due_at = ?, last_correct = TRUE, updated_at = ? WHERE learner_id = ? AND exercise_id = ?")
                    .params(next, Times.ts(base.plus(interval(next))), Times.ts(now), learnerId, key).update();
        } else {
            db.sql("UPDATE review_items SET interval_index = 0, due_at = ?, last_correct = FALSE, error_count = error_count + 1, updated_at = ? WHERE learner_id = ? AND exercise_id = ?")
                    .params(Times.ts(base), Times.ts(now), learnerId, key).update();
        }
    }

    public void postpone(String learnerId, String exerciseId) {
        ReviewItem item = find(learnerId, exerciseId);
        if (item == null) return;
        int next = item.intervalIndex() + 1;
        Instant now = clock.instant();
        db.sql("UPDATE review_items SET interval_index = ?, due_at = ?, updated_at = ? WHERE learner_id = ? AND exercise_id = ?")
                .params(next, Times.ts(now.plus(interval(next))), Times.ts(now), learnerId, exerciseId).update();
    }

    public ReviewItem find(String learnerId, String exerciseId) {
        return db.sql("SELECT * FROM review_items WHERE learner_id = ? AND exercise_id = ?").params(learnerId, exerciseId)
                .query((rs, i) -> map(rs)).optional().orElse(null);
    }

    public List<ReviewItem> due(String learnerId, int limit) {
        return db.sql("SELECT * FROM review_items WHERE learner_id = ? AND due_at <= ? ORDER BY error_count DESC, due_at, exercise_id LIMIT ?")
                .params(learnerId, Times.ts(clock.instant()), limit).query((rs, i) -> map(rs)).list();
    }

    public int dueCount(String learnerId) {
        return db.sql("SELECT COUNT(*) FROM review_items WHERE learner_id = ? AND due_at <= ?").params(learnerId, Times.ts(clock.instant())).query(Integer.class).single();
    }

    public List<ReviewItem> upcoming(String learnerId, Duration within) {
        return db.sql("SELECT * FROM review_items WHERE learner_id = ? AND due_at <= ? ORDER BY due_at, exercise_id")
                .params(learnerId, Times.ts(clock.instant().plus(within))).query((rs, i) -> map(rs)).list();
    }

    public List<ReviewItem> recurringErrors(String learnerId, int limit) {
        return db.sql("SELECT * FROM review_items WHERE learner_id = ? AND error_count >= 2 ORDER BY error_count DESC, exercise_id LIMIT ?")
                .params(learnerId, limit).query((rs, i) -> map(rs)).list();
    }

    private ReviewItem map(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new ReviewItem(rs.getString("exercise_id"), rs.getString("course_id"), rs.getString("competency_id"), rs.getInt("interval_index"),
                Times.instant(rs.getTimestamp("due_at")), rs.getBoolean("last_correct"), rs.getInt("error_count"));
    }
}
