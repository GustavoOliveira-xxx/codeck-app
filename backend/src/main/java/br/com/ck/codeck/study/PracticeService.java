package br.com.ck.codeck.study;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import br.com.ck.codeck.content.StudentViews;
import br.com.ck.codeck.gamification.StreakService;
import br.com.ck.codeck.gamification.XpService;
import br.com.ck.codeck.progress.MasteryService;
import br.com.ck.codeck.progress.ProgressService;
import br.com.ck.codeck.progress.ReviewService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.HashSet;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;

@Service
public class PracticeService {
    public static final Map<Integer, Integer> ITEMS_BY_MINUTES = Map.of(3, 4, 5, 6, 10, 10, 15, 14, 0, 8);
    private final JdbcClient db;
    private final Clock clock;
    private final ContentService content;
    private final ProgressService progress;
    private final MasteryService mastery;
    private final ReviewService reviews;
    private final XpService xp;
    private final StreakService streaks;
    private final AttemptService attempts;

    public PracticeService(JdbcClient db, Clock clock, ContentService content, ProgressService progress, MasteryService mastery,
                           ReviewService reviews, XpService xp, StreakService streaks, AttemptService attempts) {
        this.db = db; this.clock = clock; this.content = content; this.progress = progress; this.mastery = mastery;
        this.reviews = reviews; this.xp = xp; this.streaks = streaks; this.attempts = attempts;
    }

    public record Item(String courseId, int courseVersion, String exerciseId, String lessonId) {}

    @Transactional
    public ObjectNode create(String learnerId, String mode, String courseId, String competencyId, Integer minutes) {
        if (!Set.of("train", "review", "debug").contains(mode)) throw ApiException.badRequest("invalid_mode", "Use train, review ou debug");
        int m = minutes == null ? 5 : minutes;
        if (!ITEMS_BY_MINUTES.containsKey(m)) throw ApiException.badRequest("invalid_minutes", "Durações: 3, 5, 10, 15 ou 0 (livre)");
        int count = ITEMS_BY_MINUTES.get(m);
        List<Item> items = switch (mode) {
            case "review" -> reviewItems(learnerId, count);
            case "debug" -> pool(learnerId, courseId, competencyId, true, count, mode + m);
            default -> pool(learnerId, courseId, competencyId, false, count, mode + m + competencyId);
        };
        String id = Ids.uuid();
        db.sql("INSERT INTO practice_sessions (id, learner_id, mode, course_id, competency_id, minutes, items_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                .params(id, learnerId, mode, courseId, competencyId, m, Json.write(items), Times.ts(clock.instant())).update();
        return view(id, mode, m, items);
    }

    private ObjectNode view(String id, String mode, int minutes, List<Item> items) {
        ObjectNode out = Json.object();
        out.put("id", id);
        out.put("mode", mode);
        out.put("minutes", minutes);
        out.put("estimatedMinutes", minutes == 0 ? Math.max(3, items.size()) : minutes);
        ArrayNode arr = out.putArray("items");
        for (Item it : items) {
            CourseIndex c = content.version(it.courseId(), it.courseVersion());
            c.exercise(it.exerciseId()).ifPresent(ex -> {
                ObjectNode o = arr.addObject();
                o.put("courseId", it.courseId());
                o.put("courseVersion", it.courseVersion());
                o.put("lessonId", it.lessonId());
                o.set("exercise", StudentViews.exercise(ex.node(), false));
            });
        }
        return out;
    }

    Set<String> seen(String learnerId) {
        Set<String> out = new HashSet<>(db.sql("SELECT DISTINCT exercise_id FROM attempts WHERE learner_id = ?").param(learnerId).query(String.class).list());
        for (CourseIndex c : content.publishedCourses()) {
            for (CourseIndex.ExerciseRef ex : c.exercises().values()) {
                if (!"alternative".equals(ex.role()) || ex.parentId() == null) continue;
                if (out.contains(ex.id()) || out.contains(ex.parentId())) { out.add(ex.id()); out.add(ex.parentId()); }
            }
        }
        return out;
    }

    List<Item> reviewItems(String learnerId, int count) {
        Set<String> seen = seen(learnerId);
        List<Item> out = new ArrayList<>();
        Set<String> competencies = new LinkedHashSet<>();
        for (ReviewService.ReviewItem r : reviews.due(learnerId, Math.max(count * 4, 20))) {
            if (out.size() >= count) break;
            Optional<CourseIndex> c = content.publishedCourse(r.courseId());
            if (c.isEmpty()) continue;
            Optional<CourseIndex.ExerciseRef> ex = c.get().exercise(r.exerciseId());
            if (ex.isEmpty()) continue;
            List<String> options = new ArrayList<>();
            ex.get().node().path("variants").forEach(v -> options.add(v.path("id").asText()));
            if (!"code".equals(ex.get().type())) options.add(ex.get().id());
            String pick = options.stream().filter(id -> !seen.contains(id)).findFirst().orElse(null);
            if (pick == null) {
                reviews.postpone(learnerId, r.exerciseId());
                if (r.competencyId() != null) competencies.add(r.competencyId());
                continue;
            }
            seen.add(pick);
            out.add(new Item(c.get().id(), c.get().version(), pick, ex.get().lessonId()));
        }
        for (String comp : competencies) {
            if (out.size() >= count) break;
            for (Item it : pool(learnerId, null, comp, false, count - out.size(), "review" + comp)) {
                if (out.stream().noneMatch(o -> o.exerciseId().equals(it.exerciseId()))) out.add(it);
            }
        }
        return out;
    }

    List<Item> pool(String learnerId, String courseId, String competencyId, boolean debugOnly, int count, String salt) {
        var prog = progress.forLearner(learnerId);
        Set<String> seen = seen(learnerId);
        Map<String, Double> mast = mastery.effectiveByCompetency(learnerId);
        List<CourseIndex> courses = courseId != null ? List.of(content.requireActiveCourse(courseId)) : content.publishedCourses();
        record Cand(CourseIndex course, CourseIndex.ExerciseRef ex, double weight) {}
        List<Cand> cands = new ArrayList<>();
        for (CourseIndex c : courses) {
            var states = progress.states(c, prog);
            boolean anyStarted = c.lessons().stream().anyMatch(l -> prog.containsKey(l.id()));
            for (CourseIndex.ExerciseRef ex : c.exercises().values()) {
                if ("alternative".equals(ex.role()) || seen.contains(ex.id())) continue;
                CourseIndex.LessonRef l = c.lesson(ex.lessonId()).orElseThrow();
                if (l.scored()) continue;
                var st = states.get(l.id());
                boolean eligible = prog.containsKey(l.id()) || (!anyStarted && courseId != null && st != null && !"locked".equals(st.state()));
                if (!eligible) continue;
                if (competencyId != null && !competencyId.equals(ex.competency())) continue;
                if (debugOnly && !"debug".equals(ex.type())) continue;
                if ("code".equals(ex.type())) continue;
                double m = mast.getOrDefault(ex.competency(), 0.0);
                cands.add(new Cand(c, ex, 1.5 - m + ex.node().path("difficulty").asInt(1) * 0.1));
            }
        }
        cands.sort(Comparator.comparing((Cand x) -> x.ex().id()));
        long seed = (learnerId + "|" + LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC) + "|" + courseId + "|" + salt).hashCode();
        Random r = new Random(seed);
        List<Item> out = new ArrayList<>();
        List<Cand> remaining = new ArrayList<>(cands);
        while (out.size() < count && !remaining.isEmpty()) {
            double total = remaining.stream().mapToDouble(Cand::weight).sum();
            double x = r.nextDouble() * total;
            int idx = 0;
            for (; idx < remaining.size() - 1; idx++) { x -= remaining.get(idx).weight(); if (x <= 0) break; }
            Cand chosen = remaining.remove(idx);
            out.add(new Item(chosen.course().id(), chosen.course().version(), chosen.ex().id(), chosen.ex().lessonId()));
        }
        return out;
    }

    @Transactional
    public JsonNode complete(String learnerId, String sessionId, String clientEventId, Instant occurredAt) {
        String eventId = clientEventId != null ? clientEventId : "session-complete-" + sessionId;
        Optional<JsonNode> stored = attempts.storedResult(learnerId, eventId);
        if (stored.isPresent()) return stored.get();
        Map<String, Object> s = db.sql("SELECT * FROM practice_sessions WHERE id = ? AND learner_id = ?").params(sessionId, learnerId)
                .query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Sessão"));
        Instant now = clock.instant();
        Instant at = occurredAt == null || occurredAt.isAfter(now) ? now : occurredAt;
        int items = Json.read((String) s.get("items_json")).size();
        int attempted = db.sql("SELECT COUNT(DISTINCT exercise_id) FROM attempts WHERE learner_id = ? AND session_id = ?").params(learnerId, sessionId).query(Integer.class).single();
        int correct = db.sql("SELECT COUNT(DISTINCT exercise_id) FROM attempts WHERE learner_id = ? AND session_id = ? AND correct = TRUE").params(learnerId, sessionId).query(Integer.class).single();
        boolean valid = items > 0 && attempted >= Math.ceil(items * 0.6);
        String mode = (String) s.get("mode");
        int gained = 0;
        if (valid) {
            db.sql("UPDATE practice_sessions SET completed_at = COALESCE(completed_at, ?) WHERE id = ?").params(Times.ts(at), sessionId).update();
            gained = xp.award(learnerId, "session:" + sessionId, mode, sessionId, at);
        }
        ObjectNode out = Json.object();
        out.put("sessionId", sessionId);
        out.put("valid", valid);
        out.put("items", items);
        out.put("attempted", attempted);
        out.put("correct", correct);
        out.put("xpAwarded", gained);
        out.put("totalXp", xp.total(learnerId));
        var st = streaks.get(learnerId, attempts.zoneFor(learnerId, null));
        out.putObject("streak").put("current", st.current()).put("best", st.best()).put("freezes", st.freezes());
        attempts.store(learnerId, eventId, "session_complete", out);
        return out;
    }
}
