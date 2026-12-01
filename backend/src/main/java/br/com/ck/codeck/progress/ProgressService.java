package br.com.ck.codeck.progress;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.content.CourseIndex;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Progresso autoritativo por aula (tabela lesson_progress, chave learner_id + lesson_id preservada do protótipo)
 * e regras de desbloqueio: sequência dentro do módulo, módulo seguinte após concluir o anterior,
 * avanço por desafio de unidade aprovado e avaliação final após todos os módulos.
 */
@Service
public class ProgressService {
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;

    public ProgressService(JdbcClient db, Clock clock, Savepoints savepoints) { this.db = db; this.clock = clock; this.savepoints = savepoints; }

    public record LessonProgress(String lessonId, String status, boolean completed, Double score, int attempts, Instant updatedAt, String via) {}

    public record LessonState(String lessonId, String state, Double score) {}

    public Map<String, LessonProgress> forLearner(String learnerId) {
        Map<String, LessonProgress> out = new HashMap<>();
        db.sql("SELECT lesson_id, status, completed, score, attempt_count, updated_at, completed_via FROM lesson_progress WHERE learner_id = ?")
                .param(learnerId).query((rs, i) -> new LessonProgress(rs.getString("lesson_id"), rs.getString("status"), rs.getBoolean("completed"),
                        rs.getObject("score") == null ? null : rs.getDouble("score"), rs.getInt("attempt_count"), Times.instant(rs.getTimestamp("updated_at")),
                        rs.getString("completed_via")))
                .list().forEach(p -> out.put(p.lessonId(), p));
        return out;
    }

    public boolean isCompleted(String learnerId, String lessonId) {
        return db.sql("SELECT COUNT(*) FROM lesson_progress WHERE learner_id = ? AND lesson_id = ? AND completed = TRUE")
                .params(learnerId, lessonId).query(Integer.class).single() > 0;
    }

    /** Marca a aula como iniciada e conta a tentativa. Nunca rebaixa uma aula concluída. */
    public void touch(String learnerId, String courseId, int version, String lessonId, Instant at) {
        Instant now = clock.instant();
        int n = db.sql("UPDATE lesson_progress SET attempt_count = attempt_count + 1, updated_at = ?, course_id = COALESCE(course_id, ?), started_at = COALESCE(started_at, ?) WHERE learner_id = ? AND lesson_id = ?")
                .params(Times.ts(now), courseId, Times.ts(at), learnerId, lessonId).update();
        if (n == 0) {
            try {
                savepoints.isolate(() -> db.sql("INSERT INTO lesson_progress (learner_id, lesson_id, course_id, status, completed, course_version, attempt_count, started_at, updated_at) VALUES (?, ?, ?, 'IN_PROGRESS', FALSE, ?, 1, ?, ?)")
                        .params(learnerId, lessonId, courseId, version, Times.ts(at), Times.ts(now)).update());
            } catch (org.springframework.dao.DuplicateKeyException e) {
                touch(learnerId, courseId, version, lessonId, at);
            }
        }
    }

    /** @return true se a aula passou a concluída agora. */
    public boolean complete(String learnerId, String courseId, int version, String lessonId, String via, Double score, Instant at) {
        Instant now = clock.instant();
        int n = db.sql("UPDATE lesson_progress SET status = 'COMPLETED', completed = TRUE, completed_via = ?, course_version = ?, score = ?, completed_at = ?, updated_at = ? WHERE learner_id = ? AND lesson_id = ? AND completed = FALSE")
                .params(via, version, score, Times.ts(at), Times.ts(now), learnerId, lessonId).update();
        if (n > 0) return true;
        if (score != null) {
            db.sql("UPDATE lesson_progress SET score = ?, updated_at = ? WHERE learner_id = ? AND lesson_id = ? AND (score IS NULL OR score < ?)")
                    .params(score, Times.ts(now), learnerId, lessonId, score).update();
        }
        return false;
    }

    public void recordScore(String learnerId, String lessonId, double score) {
        db.sql("UPDATE lesson_progress SET score = ?, updated_at = ? WHERE learner_id = ? AND lesson_id = ? AND (score IS NULL OR score < ?)")
                .params(score, Times.ts(clock.instant()), learnerId, lessonId, score).update();
    }

    /** Estados de todas as aulas do curso para o estudante: locked, available, in_progress, completed. */
    public Map<String, LessonState> states(CourseIndex course, Map<String, LessonProgress> progress) {
        Map<String, LessonState> out = new LinkedHashMap<>();
        boolean previousModuleCleared = true;
        boolean allCleared = true;
        for (CourseIndex.ModuleRef m : course.modules()) {
            if (!m.available()) continue;
            boolean challengePassed = m.challengeId() != null && done(progress, m.challengeId());
            boolean moduleUnlocked = previousModuleCleared || challengePassed;
            boolean prevDone = true;
            boolean allLessonsDone = true;
            for (String lessonId : m.lessonIds()) {
                boolean completed = done(progress, lessonId);
                String state;
                if (completed) state = "completed";
                else if (moduleUnlocked && (prevDone || challengePassed)) state = inProgress(progress, lessonId) ? "in_progress" : "available";
                else state = "locked";
                out.put(lessonId, new LessonState(lessonId, state, score(progress, lessonId)));
                prevDone = completed;
                if (!completed) allLessonsDone = false;
            }
            if (m.challengeId() != null) {
                // Desafios ficam sempre disponíveis: funcionam como nivelamento para avançar por domínio comprovado.
                String st = challengePassed ? "completed" : (inProgress(progress, m.challengeId()) ? "in_progress" : "available");
                out.put(m.challengeId(), new LessonState(m.challengeId(), st, score(progress, m.challengeId())));
            }
            boolean cleared = allLessonsDone || challengePassed;
            previousModuleCleared = cleared;
            if (!cleared) allCleared = false;
        }
        course.lessons().stream().filter(l -> "final".equals(l.kind())).findFirst().ifPresent(f -> {
            String st = done(progress, f.id()) ? "completed" : (allClearedOf(course, progress) ? (inProgress(progress, f.id()) ? "in_progress" : "available") : "locked");
            out.put(f.id(), new LessonState(f.id(), st, score(progress, f.id())));
        });
        return out;
    }

    /** Módulos concluídos (todas as aulas obrigatórias ou desafio aprovado). */
    public boolean allClearedOf(CourseIndex course, Map<String, LessonProgress> progress) {
        for (CourseIndex.ModuleRef m : course.modules()) {
            if (!m.available()) continue;
            boolean challengePassed = m.challengeId() != null && done(progress, m.challengeId());
            boolean all = m.lessonIds().stream().allMatch(id -> done(progress, id));
            if (!all && !challengePassed) return false;
        }
        return true;
    }

    public Set<String> clearedModules(CourseIndex course, Map<String, LessonProgress> progress) {
        Set<String> out = new HashSet<>();
        for (CourseIndex.ModuleRef m : course.modules()) {
            boolean challengePassed = m.challengeId() != null && done(progress, m.challengeId());
            if (challengePassed || (!m.lessonIds().isEmpty() && m.lessonIds().stream().allMatch(id -> done(progress, id)))) out.add(m.id());
        }
        return out;
    }

    public static int completedCount(CourseIndex course, Map<String, LessonProgress> progress) {
        return (int) course.lessons().stream().filter(l -> !l.scored()).filter(l -> done(progress, l.id())).count();
    }

    public static int lessonCount(CourseIndex course) {
        return (int) course.lessons().stream().filter(l -> !l.scored()).filter(l -> course.module(l.moduleId()).map(CourseIndex.ModuleRef::available).orElse(false)).count();
    }

    private static boolean done(Map<String, LessonProgress> p, String id) { return p.containsKey(id) && p.get(id).completed(); }
    private static boolean inProgress(Map<String, LessonProgress> p, String id) { return p.containsKey(id) && !p.get(id).completed(); }
    private static Double score(Map<String, LessonProgress> p, String id) { return p.containsKey(id) ? p.get(id).score() : null; }

    /** Aulas em andamento, mais recentes primeiro. Linhas antigas sem updated_at vão para o fim em qualquer banco
     *  (no PostgreSQL, NULL viria antes em ordem decrescente). */
    public List<Map<String, Object>> inProgressLessons(String learnerId) {
        return db.sql("SELECT lesson_id, course_id, updated_at FROM lesson_progress WHERE learner_id = ? AND completed = FALSE "
                        + "ORDER BY CASE WHEN updated_at IS NULL THEN 1 ELSE 0 END, updated_at DESC, lesson_id")
                .param(learnerId).query().listOfRows();
    }
}
