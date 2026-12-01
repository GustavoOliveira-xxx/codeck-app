package br.com.ck.codeck.study;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.RateLimiter;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import br.com.ck.codeck.content.StudentViews;
import br.com.ck.codeck.gamification.AchievementService;
import br.com.ck.codeck.gamification.StreakService;
import br.com.ck.codeck.gamification.XpService;
import br.com.ck.codeck.identity.UserRepository;
import br.com.ck.codeck.notify.PreferencesService;
import br.com.ck.codeck.progress.MasteryService;
import br.com.ck.codeck.progress.ProgressService;
import br.com.ck.codeck.progress.ReviewService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Registro e correção de tentativas (online e offline pela mesma regra). Cada tentativa traz um clientEventId estável;
 * o resultado do primeiro processamento é guardado e devolvido em reenvios, sem duplicar tentativa, XP ou ofensiva.
 */
@Service
public class AttemptService {
    public static final Set<String> MODES = Set.of("lesson", "train", "review", "debug", "diagnostic");

    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;
    private final ContentService content;
    private final Grader grader;
    private final ProgressService progress;
    private final MasteryService mastery;
    private final ReviewService reviews;
    private final XpService xp;
    private final StreakService streaks;
    private final AchievementService achievements;
    private final UserRepository users;
    private final PreferencesService preferences;
    private final RateLimiter limiter;
    private final CodeckProperties props;

    public AttemptService(JdbcClient db, Clock clock, ContentService content, Grader grader, ProgressService progress, MasteryService mastery,
                          ReviewService reviews, XpService xp, StreakService streaks, AchievementService achievements, UserRepository users,
                          PreferencesService preferences, RateLimiter limiter, CodeckProperties props, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock; this.content = content; this.grader = grader; this.progress = progress; this.mastery = mastery;
        this.reviews = reviews; this.xp = xp; this.streaks = streaks; this.achievements = achievements; this.users = users;
        this.preferences = preferences; this.limiter = limiter; this.props = props;
    }

    public record AttemptCommand(String clientEventId, String courseId, Integer courseVersion, String lessonId, String exerciseId,
                                 JsonNode answer, String mode, String sessionId, Integer hintsUsed, Integer durationMs,
                                 Instant occurredAt, String timezone, Boolean offline) {}

    @Transactional
    public JsonNode submit(String learnerId, AttemptCommand cmd) {
        if (cmd.clientEventId() == null || !cmd.clientEventId().matches("^[A-Za-z0-9_-]{8,64}$"))
            throw ApiException.badRequest("invalid_event_id", "clientEventId obrigatório (8 a 64 caracteres alfanuméricos)");
        Optional<JsonNode> previous = storedResult(learnerId, cmd.clientEventId());
        if (previous.isPresent()) return withReplay(previous.get());

        String mode = cmd.mode() == null ? "lesson" : cmd.mode();
        if (!MODES.contains(mode) || "diagnostic".equals(mode)) throw ApiException.badRequest("invalid_mode", "Modo inválido");
        CourseIndex course = resolveCourse(cmd.courseId(), cmd.courseVersion());
        CourseIndex.ExerciseRef ex = course.exercise(cmd.exerciseId())
                .or(() -> content.publishedCourse(cmd.courseId()).flatMap(c -> c.exercise(cmd.exerciseId())))
                .orElseThrow(() -> ApiException.notFound("Exercício"));
        if (cmd.lessonId() != null && !cmd.lessonId().equals(ex.lessonId())) throw ApiException.badRequest("lesson_mismatch", "Exercício não pertence à aula");
        CourseIndex.LessonRef lesson = course.lesson(ex.lessonId()).orElseThrow();
        if ("lesson".equals(mode)) {
            var st = progress.states(course, progress.forLearner(learnerId)).get(lesson.id());
            if (st != null && "locked".equals(st.state())) throw new ApiException(HttpStatus.FORBIDDEN, "lesson_locked", "Conclua as aulas anteriores ou o desafio do módulo para liberar esta aula");
        }
        if ("code".equals(ex.type())) limiter.check("exec:" + learnerId, props.executor().ratePerMinute(), 60);

        Instant now = clock.instant();
        Instant occurred = cmd.occurredAt() == null || cmd.occurredAt().isAfter(now) ? now : cmd.occurredAt();
        Grader.Grade g = grader.grade(ex.node(), cmd.answer());
        ObjectNode result = Grader.toJson(g);
        result.put("clientEventId", cmd.clientEventId());
        result.put("exerciseId", ex.id());
        result.put("courseVersion", course.version());
        if ("EXEC_UNAVAILABLE".equals(g.status()) || "REJECTED".equals(g.status())) {
            // Indisponibilidade não conta como erro do estudante: oferece a atividade alternativa e não registra.
            if (ex.node().has("alternative")) result.set("alternative", StudentViews.exercise(ex.node().get("alternative"), false));
            return result;
        }
        int hints = cmd.hintsUsed() == null ? 0 : Math.max(0, Math.min(10, cmd.hintsUsed()));
        try {
            savepoints.isolate(() -> db.sql("""
                    INSERT INTO attempts (id, learner_id, client_event_id, course_id, course_version, lesson_id, exercise_id, mode, session_id, correct, status,
                      answer_json, hints_used, duration_ms, offline, occurred_at, received_at, timezone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                    .params(Ids.uuid(), learnerId, cmd.clientEventId(), course.id(), course.version(), lesson.id(), ex.id(), mode, cmd.sessionId(), g.correct(), g.status(),
                            truncate(cmd.answer() == null ? null : cmd.answer().toString()), hints, cmd.durationMs(), Boolean.TRUE.equals(cmd.offline()),
                            Times.ts(occurred), Times.ts(now), cmd.timezone())
                    .update());
        } catch (DuplicateKeyException e) {
            return storedResult(learnerId, cmd.clientEventId()).map(this::withReplay)
                    .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "in_progress", "Evento em processamento; reenvie em instantes"));
        }

        // Solução revelada após duas tentativas erradas no mesmo exercício (ou após acertar).
        int wrongBefore = db.sql("SELECT COUNT(*) FROM attempts WHERE learner_id = ? AND exercise_id = ? AND correct = FALSE").params(learnerId, ex.id()).query(Integer.class).single();
        if (g.correct() || wrongBefore >= 2) {
            JsonNode sol = Grader.solution(ex.node());
            if (sol != null) result.set("solution", sol);
        }

        if ("lesson".equals(mode)) progress.touch(learnerId, course.id(), course.version(), lesson.id(), occurred);
        mastery.record(learnerId, course.id(), ex.competency(), g.correct(), hints, occurred);
        if (!lesson.scored() || "review".equals(mode)) reviews.onAttempt(learnerId, ex, g.correct(), "review".equals(mode), occurred);
        touchEnrollment(learnerId, course.id(), now);

        ZoneId zone = zoneFor(learnerId, cmd.timezone());
        streaks.recordActivity(learnerId, occurred, zone);

        int xpAwarded = 0;
        ObjectNode lessonOut = result.putObject("lesson");
        lessonOut.put("id", lesson.id());
        if ("lesson".equals(mode)) {
            LessonOutcome o = evaluateLesson(learnerId, course, lesson, cmd.sessionId(), occurred);
            lessonOut.put("completed", o.completed());
            lessonOut.put("newlyCompleted", o.newlyCompleted());
            if (o.score() != null) lessonOut.put("score", o.score());
            if (o.passed() != null) lessonOut.put("passed", o.passed());
            lessonOut.put("remaining", o.remaining());
            xpAwarded += o.xp();
        }
        var streak = streaks.get(learnerId, zone);
        List<String> newAch = achievements.evaluate(learnerId, streak.best());
        result.put("xpAwarded", xpAwarded);
        result.put("totalXp", xp.total(learnerId));
        ObjectNode s = result.putObject("streak");
        s.put("current", streak.current());
        s.put("best", streak.best());
        s.put("freezes", streak.freezes());
        s.put("studiedToday", streak.studiedToday());
        result.set("newAchievements", Json.MAPPER.valueToTree(newAch));
        store(learnerId, cmd.clientEventId(), "attempt", result);
        return result;
    }

    public record LessonOutcome(boolean completed, boolean newlyCompleted, Double score, Boolean passed, int remaining, int xp) {}

    /**
     * Aula comum: concluída quando cada exercício obrigatório tem um acerto (o código pode ser substituído pela alternativa).
     * Desafio/avaliação final: nota = acertos na primeira resposta de cada obrigatório na sessão; aprovado se nota >= passScore.
     */
    public LessonOutcome evaluateLesson(String learnerId, CourseIndex course, CourseIndex.LessonRef lesson, String sessionId, Instant at) {
        List<CourseIndex.ExerciseRef> required = course.requiredExercises(lesson.id());
        boolean wasCompleted = progress.isCompleted(learnerId, lesson.id());
        if (!lesson.scored()) {
            List<String> correctIds = db.sql("SELECT DISTINCT exercise_id FROM attempts WHERE learner_id = ? AND lesson_id = ? AND correct = TRUE")
                    .params(learnerId, lesson.id()).query(String.class).list();
            int remaining = 0;
            for (CourseIndex.ExerciseRef r : required) {
                String alt = r.node().has("alternative") ? r.node().get("alternative").path("id").asText() : null;
                if (!correctIds.contains(r.id()) && (alt == null || !correctIds.contains(alt))) remaining++;
            }
            if (remaining > 0) return new LessonOutcome(wasCompleted, false, null, null, remaining, 0);
            String via = "mission".equals(lesson.kind()) ? "mission" : "lesson";
            boolean newly = progress.complete(learnerId, course.id(), course.version(), lesson.id(), via, null, at);
            int gained = newly ? xp.award(learnerId, "lesson:" + lesson.id(), via, lesson.id(), at) : 0;
            return new LessonOutcome(true, newly, null, null, 0, gained);
        }
        if (sessionId == null) return new LessonOutcome(wasCompleted, false, null, null, required.size(), 0);
        Map<String, Boolean> first = new LinkedHashMap<>();
        db.sql("SELECT exercise_id, correct FROM attempts WHERE learner_id = ? AND lesson_id = ? AND session_id = ? ORDER BY occurred_at, received_at")
                .params(learnerId, lesson.id(), sessionId).query().listOfRows()
                .forEach(r -> first.putIfAbsent((String) r.get("exercise_id"), Boolean.TRUE.equals(asBool(r.get("correct")))));
        int answered = 0, correct = 0;
        for (CourseIndex.ExerciseRef r : required) {
            String alt = r.node().has("alternative") ? r.node().get("alternative").path("id").asText() : null;
            Boolean v = first.containsKey(r.id()) ? first.get(r.id()) : (alt != null ? first.get(alt) : null);
            if (v != null) { answered++; if (v) correct++; }
        }
        int remaining = required.size() - answered;
        if (remaining > 0) return new LessonOutcome(wasCompleted, false, null, null, remaining, 0);
        double score = required.isEmpty() ? 1.0 : (double) correct / required.size();
        boolean passed = score + 1e-9 >= lesson.passScore();
        int gained = 0;
        boolean newly = false;
        if (passed) {
            String via = "final".equals(lesson.kind()) ? "final" : "challenge";
            newly = progress.complete(learnerId, course.id(), course.version(), lesson.id(), via, score, at);
            if (newly) gained = xp.award(learnerId, "challenge:" + lesson.id(), "final".equals(lesson.kind()) ? "final" : "challenge", lesson.id(), at);
        } else {
            progress.recordScore(learnerId, lesson.id(), score);
        }
        return new LessonOutcome(wasCompleted || passed, newly, score, passed, 0, gained);
    }

    public CourseIndex resolveCourse(String courseId, Integer version) {
        if (courseId == null) throw ApiException.badRequest("course_required", "courseId obrigatório");
        if (version != null) {
            try { return content.version(courseId, version); } catch (ApiException ignored) { /* cai para a publicada */ }
        }
        return content.publishedCourse(courseId).orElseThrow(() -> ApiException.notFound("Curso"));
    }

    public ZoneId zoneFor(String learnerId, String fallback) {
        return users.findByLearner(learnerId).map(u -> preferences.zone(u.id())).orElse(Times.zone(fallback));
    }

    void touchEnrollment(String learnerId, String courseId, Instant now) {
        int n = db.sql("UPDATE enrollments SET last_activity_at = ? WHERE learner_id = ? AND course_id = ?").params(Times.ts(now), learnerId, courseId).update();
        if (n == 0) {
            try {
                savepoints.isolate(() -> db.sql("INSERT INTO enrollments (learner_id, course_id, enrolled_at, last_activity_at) VALUES (?, ?, ?, ?)").params(learnerId, courseId, Times.ts(now), Times.ts(now)).update());
            } catch (DuplicateKeyException ignored) { }
        }
    }

    public Optional<JsonNode> storedResult(String learnerId, String clientEventId) {
        return db.sql("SELECT result_json FROM sync_events WHERE learner_id = ? AND client_event_id = ?").params(learnerId, clientEventId)
                .query(String.class).optional().map(Json::read);
    }

    public void store(String learnerId, String clientEventId, String type, JsonNode result) {
        try {
            savepoints.isolate(() -> db.sql("INSERT INTO sync_events (learner_id, client_event_id, event_type, result_json, processed_at) VALUES (?, ?, ?, ?, ?)")
                    .params(learnerId, clientEventId, type, Json.write(result), Times.ts(clock.instant())).update());
        } catch (DuplicateKeyException ignored) { }
    }

    private JsonNode withReplay(JsonNode stored) {
        ObjectNode o = stored.deepCopy();
        o.put("replayed", true);
        o.put("xpAwarded", 0);
        return o;
    }

    private static String truncate(String s) { return s == null ? null : (s.length() > 20000 ? s.substring(0, 20000) : s); }

    private static Boolean asBool(Object o) {
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        return false;
    }

    public Optional<String> resolveSessionMode(String learnerId, String sessionId) {
        return db.sql("SELECT mode FROM practice_sessions WHERE id = ? AND learner_id = ?").params(sessionId, learnerId).query(String.class).optional();
    }

    public List<Map<String, Object>> history(String learnerId, int limit) {
        return new ArrayList<>(db.sql("SELECT course_id, lesson_id, exercise_id, mode, correct, occurred_at FROM attempts WHERE learner_id = ? ORDER BY occurred_at DESC LIMIT ?")
                .params(learnerId, limit).query().listOfRows());
    }
}
