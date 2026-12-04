package br.com.ck.codeck.content;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.executor.ExecutorClient;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.User;
import br.com.ck.codeck.learner.LearnerService;
import br.com.ck.codeck.progress.ProgressService;
import br.com.ck.codeck.study.AttemptService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api")
@Tag(name = "Catálogo e aulas", description = "Catálogo com disponibilidade por módulo e idioma, trilhas e aulas (modelo do estudante, sem gabarito)")
public class CatalogController {
    private final ContentService content;
    private final ProgressService progress;
    private final LearnerService learners;
    private final AttemptService attempts;
    private final JdbcClient db;
    private final Set<String> previewLessons;
    private final ExecutorClient executor;

    public CatalogController(ContentService content, ProgressService progress, LearnerService learners, AttemptService attempts,
                             JdbcClient db, CodeckProperties props, ExecutorClient executor) {
        this.content = content; this.progress = progress; this.learners = learners; this.attempts = attempts; this.db = db; this.executor = executor;
        this.previewLessons = props.anonymousPreviewLessons() == null ? Set.of() : Set.copyOf(props.anonymousPreviewLessons());
    }

    @GetMapping("/catalog")
    @Operation(summary = "Cursos publicados com cobertura real, versão, padrão e disponibilidade por módulo e idioma")
    public ArrayNode catalog() {
        ArrayNode out = Json.MAPPER.createArrayNode();
        String learner = CurrentUser.get().map(User::learnerId).orElse(null);
        var prog = learner == null ? Map.<String, ProgressService.LessonProgress>of() : progress.forLearner(learner);
        List<String> following = learner == null ? List.of() : db.sql("SELECT course_id FROM enrollments WHERE learner_id = ?").param(learner).query(String.class).list();
        for (CourseIndex c : content.publishedCourses()) {
            ObjectNode o = summary(c);
            if (learner != null) {
                o.put("following", following.contains(c.id()));
                o.put("completedLessons", ProgressService.completedCount(c, prog));
            }
            out.add(o);
        }
        return out;
    }

    private ObjectNode summary(CourseIndex c) {
        JsonNode d = c.doc();
        ObjectNode o = Json.object();
        o.put("id", c.id());
        o.put("version", c.version());
        for (String f : new String[]{"title", "description", "completeness", "standard", "languages", "versionCheck", "objectives", "prerequisites", "changelog", "levels"}) {
            if (d.has(f)) o.set(f, d.get(f));
        }
        ArrayNode mods = o.putArray("modules");
        int lessons = 0, exercises = 0;
        for (CourseIndex.ModuleRef m : c.modules()) {
            ObjectNode mo = mods.addObject();
            mo.put("id", m.id());
            mo.set("title", m.node().get("title"));
            mo.set("summary", m.node().get("summary"));
            mo.set("level", m.node().get("level"));
            mo.set("status", m.node().get("status"));
            mo.set("languages", m.node().get("languages"));
            mo.put("lessons", m.lessonIds().size());
            mo.put("hasChallenge", m.challengeId() != null);
            if (m.available()) lessons += m.lessonIds().size();
        }
        for (CourseIndex.ExerciseRef e : c.exercises().values()) if ("main".equals(e.role())) exercises++;
        o.put("lessonCount", lessons);
        o.put("exerciseCount", exercises);
        o.put("hasFinalAssessment", d.has("finalAssessment"));
        o.put("projectCount", d.path("projects").size());
        return o;
    }

    @GetMapping("/courses/{courseId}")
    @Operation(summary = "Estrutura do curso (níveis, módulos, unidades, aulas, desafios, projetos) com o estado de cada aula para o estudante")
    public ObjectNode course(@PathVariable String courseId) {
        CourseIndex c = content.requireActiveCourse(courseId);
        ObjectNode o = summary(c);
        String learner = CurrentUser.get().map(User::learnerId).orElse(null);
        var states = learner == null ? Map.<String, ProgressService.LessonState>of() : progress.states(c, progress.forLearner(learner));
        ArrayNode mods = o.putArray("structure");
        for (JsonNode m : c.doc().path("modules")) {
            ObjectNode mo = mods.addObject();
            mo.set("id", m.get("id"));
            mo.set("title", m.get("title"));
            mo.set("summary", m.get("summary"));
            mo.set("status", m.get("status"));
            mo.set("languages", m.get("languages"));
            mo.set("level", m.get("level"));
            ArrayNode units = mo.putArray("units");
            for (JsonNode u : m.path("units")) {
                ObjectNode uo = units.addObject();
                uo.set("id", u.get("id"));
                uo.set("title", u.get("title"));
                ArrayNode ls = uo.putArray("lessons");
                for (JsonNode l : u.path("lessons")) ls.add(lessonSummary(l, states));
            }
            if (m.has("challenge")) mo.set("challenge", lessonSummary(m.get("challenge"), states));
        }
        if (c.doc().has("finalAssessment")) o.set("finalAssessment", lessonSummary(c.doc().get("finalAssessment"), states));
        if (c.doc().has("projects")) o.set("projects", c.doc().get("projects"));
        if (c.doc().has("competencies")) o.set("competencies", c.doc().get("competencies"));
        if (learner != null) {
            o.put("following", db.sql("SELECT COUNT(*) FROM enrollments WHERE learner_id = ? AND course_id = ?").params(learner, courseId).query(Integer.class).single() > 0);
        }
        return o;
    }

    private ObjectNode lessonSummary(JsonNode l, Map<String, ProgressService.LessonState> states) {
        ObjectNode o = Json.object();
        o.set("id", l.get("id"));
        o.set("kind", l.get("kind"));
        o.set("title", l.get("title"));
        o.set("objective", l.get("objective"));
        o.put("minutes", l.path("minutes").asInt(5));
        o.put("exercises", l.path("exercises").size());
        var st = states.get(l.path("id").asText());
        o.put("state", st == null ? (CurrentUser.get().isPresent() ? "locked" : "preview") : st.state());
        if (st != null && st.score() != null) o.put("score", st.score());
        return o;
    }

    @GetMapping("/lessons/{lessonId}")
    @Operation(summary = "Aula para o estudante: explicação, exemplos e exercícios sem gabarito (com chave offline em hash) e estado atual")
    public ObjectNode lesson(@PathVariable String lessonId, HttpServletRequest req, HttpServletResponse res) {
        CourseIndex.LessonRef ref = content.findPublishedLesson(lessonId).orElseThrow(() -> ApiException.notFound("Aula"));
        boolean preview = previewLessons.contains(lessonId);
        String learner = learners.resolve(req, res, preview);
        CourseIndex c = content.requireActiveCourse(ref.courseId());
        var prog = progress.forLearner(learner);
        var st = progress.states(c, prog).get(lessonId);
        if (st != null && "locked".equals(st.state()) && CurrentUser.get().isPresent()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "lesson_locked", "Conclua as aulas anteriores ou o desafio do módulo para liberar esta aula");
        }
        for (JsonNode ex : ref.node().path("exercises")) {
            if ("code".equals(ex.path("type").asText())) { executor.wake(); break; }
        }
        ObjectNode o = StudentViews.lesson(ref);
        o.put("courseVersion", c.version());
        o.set("courseTitle", c.doc().get("title"));
        o.set("moduleLanguages", ref.moduleId() == null ? c.doc().get("languages") : c.module(ref.moduleId()).map(m -> m.node().get("languages")).orElse(null));
        o.put("state", st == null ? "available" : st.state());
        o.put("completed", prog.containsKey(lessonId) && prog.get(lessonId).completed());
        ArrayNode seen = o.putArray("seenExercises");
        db.sql("SELECT DISTINCT exercise_id FROM attempts WHERE learner_id = ? AND lesson_id = ? ORDER BY exercise_id").params(learner, lessonId)
                .query(String.class).list().forEach(seen::add);
        ArrayNode solved = o.putArray("solvedExercises");
        db.sql("SELECT DISTINCT exercise_id FROM attempts WHERE learner_id = ? AND lesson_id = ? AND correct = TRUE ORDER BY exercise_id").params(learner, lessonId)
                .query(String.class).list().forEach(solved::add);
        List<CourseIndex.LessonRef> all = c.lessons();
        for (int i = ref.order() + 1; i < all.size(); i++) {
            CourseIndex.LessonRef n = all.get(i);
            if (!"challenge".equals(n.kind())) { o.put("nextLessonId", n.id()); break; }
        }
        return o;
    }

    public record LessonAttemptRequest(String clientEventId, String exerciseId, JsonNode answer, Integer courseVersion, String sessionId,
                                       Integer hintsUsed, Integer durationMs, Instant occurredAt, String timezone, Boolean offline) {}

    @PostMapping("/lessons/{lessonId}/attempts")
    @Operation(summary = "Envia a resposta de um exercício da aula", description = """
            Idempotente por clientEventId: reenviar devolve o mesmo resultado com replayed=true e xpAwarded=0.
            Formatos de answer: multiple_choice "id"; true_false true/false; fill_blank ["...", ...]; order ["id", ...];
            match/flowchart {"esq": "dir"}; output "texto"; debug {"line": 2, "option": "a"}; code "código-fonte".
            Para desafios e avaliação final, envie o mesmo sessionId em todas as respostas da tentativa.
            Status: GRADED, WRONG_OUTPUT, COMPILE_ERROR, RUNTIME_ERROR, TIMEOUT, OUTPUT_LIMIT, EXEC_UNAVAILABLE (inclui alternative), REJECTED.""")
    public JsonNode attempt(@PathVariable String lessonId, @RequestBody LessonAttemptRequest r, HttpServletRequest req, HttpServletResponse res) {
        CourseIndex.LessonRef ref = content.findPublishedLesson(lessonId).orElseThrow(() -> ApiException.notFound("Aula"));
        String learner = learners.resolve(req, res, previewLessons.contains(lessonId));
        return attempts.submit(learner, new AttemptService.AttemptCommand(r.clientEventId(), ref.courseId(), r.courseVersion(), lessonId, r.exerciseId(),
                r.answer(), "lesson", r.sessionId(), r.hintsUsed(), r.durationMs(), r.occurredAt(), r.timezone(), r.offline()));
    }

    @GetMapping("/tracks")
    @Operation(summary = "Trilhas (lógica, front-end, back-end, full-stack, mobile, dados) que reutilizam módulos por referência")
    public ArrayNode tracks() {
        ArrayNode out = Json.MAPPER.createArrayNode();
        JsonNode doc = content.publishedDocument(ContentService.TRACKS_ID).orElse(null);
        if (doc == null) return out;
        String learner = CurrentUser.get().map(User::learnerId).orElse(null);
        var prog = learner == null ? Map.<String, ProgressService.LessonProgress>of() : progress.forLearner(learner);
        for (JsonNode t : doc.path("tracks")) {
            ObjectNode to = out.addObject();
            to.set("id", t.get("id"));
            to.set("title", t.get("title"));
            to.set("description", t.get("description"));
            ArrayNode steps = to.putArray("steps");
            for (JsonNode s : t.path("steps")) {
                String cid = s.path("courseId").asText(), mid = s.path("moduleId").asText();
                content.publishedCourse(cid).filter(c -> !content.archived(cid)).ifPresent(c -> c.module(mid).ifPresent(m -> {
                    ObjectNode so = steps.addObject();
                    so.put("courseId", cid);
                    so.put("moduleId", mid);
                    so.set("courseTitle", c.doc().get("title"));
                    so.set("moduleTitle", m.node().get("title"));
                    so.set("status", m.node().get("status"));
                    so.put("lessons", m.lessonIds().size());
                    if (learner != null) so.put("cleared", progress.clearedModules(c, prog).contains(mid));
                }));
            }
        }
        return out;
    }
}
