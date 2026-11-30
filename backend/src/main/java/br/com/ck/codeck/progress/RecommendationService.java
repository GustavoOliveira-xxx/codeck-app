package br.com.ck.codeck.progress;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.IntSupplier;
import java.util.function.Supplier;

/**
 * Próxima sugestão por regras determinísticas, na ordem configurável:
 * 1) aula em andamento; 2) revisão vencida (motivo: erro recorrente quando houver); 3) próxima aula disponível
 * nos cursos seguidos (curso com atividade mais recente primeiro; empate pelo id). Mesma entrada, mesma saída.
 */
@Service
public class RecommendationService {
    private final JdbcClient db;
    private final ContentService content;
    private final ProgressService progress;
    private final ReviewService reviews;

    public RecommendationService(JdbcClient db, ContentService content, ProgressService progress, ReviewService reviews) {
        this.db = db; this.content = content; this.progress = progress; this.reviews = reviews;
    }

    public ObjectNode next(String learnerId) {
        return next(learnerId, progress.forLearner(learnerId), () -> reviews.dueCount(learnerId), () -> enrolledIds(learnerId));
    }

    public List<String> enrolledIds(String learnerId) {
        return db.sql("SELECT course_id FROM enrollments WHERE learner_id = ? ORDER BY last_activity_at DESC, course_id")
                .param(learnerId).query(String.class).list();
    }

    public ObjectNode next(String learnerId, Map<String, ProgressService.LessonProgress> prog, IntSupplier dueCount,
                           Supplier<List<String>> enrolledCourses) {
        // 1. Aula em andamento (mais recente).
        for (Map<String, Object> row : progress.inProgressLessons(learnerId)) {
            String courseId = (String) row.get("course_id");
            Optional<CourseIndex> c = courseId == null ? Optional.empty() : content.publishedCourse(courseId).filter(x -> !content.archived(x.id()));
            if (c.isEmpty()) continue;
            Optional<CourseIndex.LessonRef> l = c.get().lesson((String) row.get("lesson_id"));
            if (l.isEmpty()) continue;
            var st = progress.states(c.get(), prog).get(l.get().id());
            if (st != null && "locked".equals(st.state())) continue;
            return lesson(c.get(), l.get(), "in_progress");
        }
        // 2. Revisões vencidas.
        int due = dueCount.getAsInt();
        if (due > 0) {
            ObjectNode o = Json.object();
            o.put("type", "review");
            o.put("count", due);
            o.put("reason", reviews.recurringErrors(learnerId, 1).isEmpty() ? "review_due" : "recurring_error");
            o.put("estimatedMinutes", Math.min(15, Math.max(3, due)));
            return o;
        }
        // 3. Próxima aula disponível nos cursos seguidos.
        List<String> enrolled = enrolledCourses.get();
        for (String courseId : enrolled) {
            Optional<CourseIndex> c = content.publishedCourse(courseId).filter(x -> !content.archived(x.id()));
            if (c.isEmpty()) continue;
            var states = progress.states(c.get(), prog);
            for (CourseIndex.LessonRef l : c.get().lessons()) {
                var st = states.get(l.id());
                if (st == null || "challenge".equals(l.kind())) continue;
                if ("available".equals(st.state()) || "in_progress".equals(st.state())) return lesson(c.get(), l, "next");
            }
        }
        ObjectNode o = Json.object();
        o.put("type", "choose_course");
        o.put("reason", enrolled.isEmpty() ? "no_course" : "all_done");
        return o;
    }

    private ObjectNode lesson(CourseIndex c, CourseIndex.LessonRef l, String reason) {
        ObjectNode o = Json.object();
        o.put("type", "lesson");
        o.put("reason", reason);
        o.put("courseId", c.id());
        o.put("lessonId", l.id());
        o.put("kind", l.kind());
        o.set("title", l.node().get("title"));
        o.set("courseTitle", c.doc().get("title"));
        o.put("estimatedMinutes", l.node().path("minutes").asInt(5));
        return o;
    }
}
