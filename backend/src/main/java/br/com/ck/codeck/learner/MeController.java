package br.com.ck.codeck.learner;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Cookies;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import br.com.ck.codeck.gamification.AchievementService;
import br.com.ck.codeck.gamification.StreakService;
import br.com.ck.codeck.gamification.XpService;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.MeView;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.identity.User;
import br.com.ck.codeck.identity.UserRepository;
import br.com.ck.codeck.notify.PreferencesService;
import br.com.ck.codeck.privacy.PrivacyService;
import br.com.ck.codeck.progress.MasteryService;
import br.com.ck.codeck.progress.ProgressService;
import br.com.ck.codeck.progress.RecommendationService;
import br.com.ck.codeck.progress.ReviewService;
import br.com.ck.codeck.study.AttemptService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/me")
@RequireRole
@Tag(name = "Perfil", description = "Onboarding, preferências, painel, evolução e privacidade (dados sempre da própria conta)")
public class MeController {
    private static final Set<String> EXPERIENCE = Set.of("none", "beginner", "intermediate", "professional");
    private static final Set<String> GOALS = Set.of("career", "school", "work", "hobby", "interview_prep", "other");

    private final JdbcClient db;
    private final Clock clock;
    private final MeView meView;
    private final UserRepository users;
    private final PreferencesService preferences;
    private final XpService xp;
    private final StreakService streaks;
    private final RecommendationService recommendations;
    private final ReviewService reviews;
    private final ContentService content;
    private final ProgressService progress;
    private final MasteryService mastery;
    private final AchievementService achievements;
    private final AttemptService attempts;
    private final PrivacyService privacy;
    private final Cookies cookies;

    public MeController(JdbcClient db, Clock clock, MeView meView, UserRepository users, PreferencesService preferences, XpService xp,
                        StreakService streaks, RecommendationService recommendations, ReviewService reviews, ContentService content,
                        ProgressService progress, MasteryService mastery, AchievementService achievements, AttemptService attempts,
                        PrivacyService privacy, Cookies cookies) {
        this.db = db; this.clock = clock; this.meView = meView; this.users = users; this.preferences = preferences; this.xp = xp;
        this.streaks = streaks; this.recommendations = recommendations; this.reviews = reviews; this.content = content;
        this.progress = progress; this.mastery = mastery; this.achievements = achievements; this.attempts = attempts;
        this.privacy = privacy; this.cookies = cookies;
    }

    public record ProfileRequest(String experience, String goal, List<String> interests, List<String> knownLanguages,
                                 List<String> difficulties, String startChoice) {}
    public record ConsentRequest(boolean acceptTerms, String ageGroup, boolean guardianConsent) {}
    public record NameRequest(String displayName) {}
    public record DeleteRequest(String confirmation) {}

    @GetMapping("/profile")
    @Operation(summary = "Autodeclaração do onboarding")
    public Map<String, Object> profile() {
        User u = CurrentUser.require();
        return db.sql("SELECT experience, goal, interests, known_languages, difficulties, start_choice, onboarded_at FROM learner_profiles WHERE user_id = ?")
                .param(u.id()).query().listOfRows().stream().findFirst().map(this::profileView).orElseGet(LinkedHashMap::new);
    }

    private Map<String, Object> profileView(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("experience", r.get("experience"));
        m.put("goal", r.get("goal"));
        m.put("interests", split(r.get("interests")));
        m.put("knownLanguages", split(r.get("known_languages")));
        m.put("difficulties", split(r.get("difficulties")));
        m.put("startChoice", r.get("start_choice"));
        m.put("onboardedAt", r.get("onboarded_at"));
        return m;
    }

    private static List<String> split(Object o) { return o == null || o.toString().isBlank() ? List.of() : List.of(o.toString().split(",")); }

    @PutMapping("/profile")
    @Operation(summary = "Salva ou ajusta a autodeclaração (pode ser corrigida a qualquer momento)")
    public Map<String, Object> saveProfile(@RequestBody ProfileRequest r) {
        User u = CurrentUser.require();
        if (r.experience() != null && !EXPERIENCE.contains(r.experience())) throw ApiException.badRequest("invalid_experience", "Experiência inválida");
        if (r.goal() != null && !GOALS.contains(r.goal())) throw ApiException.badRequest("invalid_goal", "Objetivo inválido");
        if (r.startChoice() != null && !Set.of("zero", "diagnostic").contains(r.startChoice())) throw ApiException.badRequest("invalid_start", "Escolha inválida");
        String interests = join(r.interests()), langs = join(r.knownLanguages()), diffs = join(r.difficulties());
        var now = Times.ts(clock.instant());
        int n = db.sql("UPDATE learner_profiles SET experience = ?, goal = ?, interests = ?, known_languages = ?, difficulties = ?, start_choice = ?, onboarded_at = COALESCE(onboarded_at, ?), updated_at = ? WHERE user_id = ?")
                .params(r.experience(), r.goal(), interests, langs, diffs, r.startChoice(), now, now, u.id()).update();
        if (n == 0) {
            db.sql("INSERT INTO learner_profiles (user_id, experience, goal, interests, known_languages, difficulties, start_choice, onboarded_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
                    .params(u.id(), r.experience(), r.goal(), interests, langs, diffs, r.startChoice(), now, now).update();
        }
        return profile();
    }

    private static String join(List<String> l) {
        if (l == null) return null;
        String s = String.join(",", l.stream().map(x -> x.replaceAll("[^A-Za-z0-9#+_. -]", "").trim()).filter(x -> !x.isEmpty()).limit(20).toList());
        return s.length() > 400 ? s.substring(0, 400) : s;
    }

    @PostMapping("/consent")
    @Operation(summary = "Aceite de termos e faixa etária (contas criadas via Google)")
    public Map<String, Object> consent(@RequestBody ConsentRequest r) {
        User u = CurrentUser.require();
        if (!r.acceptTerms()) throw ApiException.badRequest("terms_required", "É preciso aceitar os termos e a política de privacidade");
        boolean minor = "minor".equals(r.ageGroup());
        if (!"adult".equals(r.ageGroup()) && !minor) throw ApiException.badRequest("age_required", "Informe a faixa etária");
        if (minor && !r.guardianConsent()) throw ApiException.badRequest("guardian_consent_required", "Menores de 18 anos precisam da autorização de um responsável");
        var now = Times.ts(clock.instant());
        db.sql("UPDATE users SET terms_accepted_at = ?, minor = ?, guardian_consent_at = ?, updated_at = ? WHERE id = ?")
                .params(now, minor, minor ? now : null, now, u.id()).update();
        return meView.of(users.findById(u.id()).orElseThrow());
    }

    @PutMapping("/display-name")
    public Map<String, Object> displayName(@RequestBody NameRequest r) {
        User u = CurrentUser.require();
        String n = r.displayName() == null ? "" : r.displayName().trim();
        if (n.isEmpty() || n.length() > 80) throw ApiException.badRequest("invalid_name", "Nome de 1 a 80 caracteres");
        users.updateDisplayName(u.id(), n, clock.instant());
        return meView.of(users.findById(u.id()).orElseThrow());
    }

    @GetMapping("/preferences")
    public PreferencesService.Preferences getPreferences() { return preferences.get(CurrentUser.require().id()); }

    @PutMapping("/preferences")
    @Operation(summary = "Idioma, fuso, movimento reduzido e lembretes (estudo, ofensiva, revisões, novos conteúdos, horários silenciosos)")
    public PreferencesService.Preferences putPreferences(@RequestBody PreferencesService.Preferences p) {
        return preferences.update(CurrentUser.require().id(), p);
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Painel de Aprender: recomendação justificada, XP, ofensiva, revisões e cursos seguidos")
    public Map<String, Object> dashboard() {
        User u = CurrentUser.require();
        String learner = u.learnerId();
        Map<String, Object> out = new LinkedHashMap<>();
        var prog = progress.forLearner(learner);
        var enrolled = recommendations.enrolledIds(learner);
        int due = reviews.dueCount(learner);
        out.put("recommendation", recommendations.next(learner, prog, () -> due, () -> enrolled));
        out.put("totalXp", xp.total(learner));
        out.put("streak", streaks.get(learner, preferences.zone(u.id())));
        out.put("dueReviews", due);
        out.put("courses", enrolledCourses(enrolled, prog));
        out.put("achievements", achievements.list(learner).size());
        out.put("diagnostic", db.sql("SELECT status, result_level FROM diagnostic_states WHERE user_id = ?").param(u.id()).query().listOfRows().stream().findFirst().orElse(Map.of("status", "NOT_STARTED")));
        return out;
    }

    private List<Map<String, Object>> enrolledCourses(List<String> enrolled, Map<String, ProgressService.LessonProgress> prog) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String courseId : enrolled) {
            content.publishedCourse(courseId).filter(c -> !content.archived(c.id())).ifPresent(c -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", c.id());
                m.put("title", c.doc().get("title"));
                m.put("completed", ProgressService.completedCount(c, prog));
                m.put("total", ProgressService.lessonCount(c));
                m.put("completeness", c.doc().path("completeness").asText());
                out.add(m);
            });
        }
        return out;
    }

    @PostMapping("/courses/{courseId}/follow")
    @Operation(summary = "Seguir um curso (vários cursos ao mesmo tempo, sem limite)")
    public Map<String, Object> follow(@PathVariable String courseId) {
        User u = CurrentUser.require();
        content.requireActiveCourse(courseId);
        var now = Times.ts(clock.instant());
        int n = db.sql("SELECT COUNT(*) FROM enrollments WHERE learner_id = ? AND course_id = ?").params(u.learnerId(), courseId).query(Integer.class).single();
        if (n == 0) db.sql("INSERT INTO enrollments (learner_id, course_id, enrolled_at, last_activity_at) VALUES (?, ?, ?, ?)").params(u.learnerId(), courseId, now, now).update();
        else db.sql("UPDATE enrollments SET last_activity_at = ? WHERE learner_id = ? AND course_id = ?").params(now, u.learnerId(), courseId).update();
        return Map.of("following", true);
    }

    @DeleteMapping("/courses/{courseId}/follow")
    @Operation(summary = "Deixar de seguir (o progresso é preservado)")
    public Map<String, Object> unfollow(@PathVariable String courseId) {
        db.sql("DELETE FROM enrollments WHERE learner_id = ? AND course_id = ?").params(CurrentUser.require().learnerId(), courseId).update();
        return Map.of("following", false);
    }

    @GetMapping("/evolution")
    @Operation(summary = "Evolução em linguagem simples: competências estudadas, temas para revisar e próximas revisões")
    public Map<String, Object> evolution() {
        User u = CurrentUser.require();
        String learner = u.learnerId();
        List<Map<String, Object>> studied = new ArrayList<>(), toReview = new ArrayList<>();
        for (MasteryService.Mastery m : mastery.list(learner)) {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("competencyId", m.competencyId());
            x.put("courseId", m.courseId());
            content.publishedCourse(m.courseId()).ifPresent(c -> c.doc().path("competencies").forEach(k -> { if (k.path("id").asText().equals(m.competencyId())) x.put("title", k.get("title")); }));
            x.put("confidence", Math.round(m.effective() * 100) / 100.0);
            x.put("correct", m.correct());
            x.put("wrong", m.wrong());
            x.put("hints", m.hints());
            x.put("lastPracticedAt", m.lastPracticedAt());
            x.put("level", m.effective() >= 0.8 ? "strong" : m.effective() >= 0.5 ? "developing" : "review");
            studied.add(x);
            if (m.effective() < 0.5 || m.wrong() > m.correct()) toReview.add(x);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("studied", studied);
        out.put("toReview", toReview);
        out.put("dueReviews", reviews.dueCount(learner));
        out.put("upcomingReviews", reviews.upcoming(learner, Duration.ofDays(7)).size());
        out.put("recurringErrors", reviews.recurringErrors(learner, 5));
        return out;
    }

    @GetMapping("/history")
    @Operation(summary = "Histórico recente de tentativas e XP")
    public Map<String, Object> history() {
        User u = CurrentUser.require();
        return Map.of("attempts", attempts.history(u.learnerId(), 50), "xp", xp.recent(u.learnerId(), 50));
    }

    @GetMapping("/export")
    @Operation(summary = "Exporta os dados da conta em JSON legível (exige autenticação recente)")
    public ResponseEntity<Map<String, Object>> export() {
        privacy.requireRecentAuth();
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=codeck-dados.json").body(privacy.export(CurrentUser.require()));
    }

    @PostMapping("/delete")
    @Operation(summary = "Exclui a conta e os dados (exige autenticação recente e confirmação EXCLUIR)")
    public ResponseEntity<Void> delete(@RequestBody DeleteRequest r, HttpServletResponse res) {
        privacy.delete(CurrentUser.require(), r.confirmation());
        cookies.clear(res, Cookies.SESSION, true);
        return ResponseEntity.noContent().build();
    }
}
