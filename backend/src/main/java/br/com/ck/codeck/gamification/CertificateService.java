package br.com.ck.codeck.gamification;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import br.com.ck.codeck.identity.User;
import br.com.ck.codeck.progress.ProgressService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Certificado educacional gratuito: exige curso publicado como completo, atividades obrigatórias concluídas
 * (aulas ou módulos liberados por desafio) e aprovação na avaliação final. A verificação pública mostra
 * somente os campos escolhidos pelo estudante, mais curso, data, versão e natureza da certificação.
 */
@Service
public class CertificateService {
    public static final Set<String> OPTIONAL_PUBLIC = Set.of("name", "score");
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;
    private final ContentService content;
    private final ProgressService progress;

    public CertificateService(JdbcClient db, Clock clock, ContentService content, ProgressService progress, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock; this.content = content; this.progress = progress;
    }

    public record Eligibility(boolean eligible, List<String> missing) {}

    public Eligibility eligibility(String learnerId, CourseIndex course) {
        List<String> missing = new ArrayList<>();
        if (!course.complete()) missing.add("course_not_complete");
        var p = progress.forLearner(learnerId);
        if (!progress.allClearedOf(course, p)) missing.add("required_activities");
        Optional<CourseIndex.LessonRef> fin = course.lessons().stream().filter(l -> "final".equals(l.kind())).findFirst();
        if (fin.isEmpty() || !(p.containsKey(fin.get().id()) && p.get(fin.get().id()).completed())) missing.add("final_assessment");
        return new Eligibility(missing.isEmpty(), missing);
    }

    public Map<String, Object> issue(User user, String courseId, List<String> publicFields) {
        CourseIndex course = content.requireActiveCourse(courseId);
        Optional<Map<String, Object>> existing = findForUser(user.id(), courseId);
        if (existing.isPresent()) return existing.get();
        Eligibility e = eligibility(user.learnerId(), course);
        if (!e.eligible()) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "not_eligible", "Requisitos do certificado ainda não cumpridos", e.missing());
        var p = progress.forLearner(user.learnerId());
        String finalId = course.lessons().stream().filter(l -> "final".equals(l.kind())).findFirst().orElseThrow().id();
        double score = Optional.ofNullable(p.get(finalId).score()).orElse(1.0);
        String fields = String.join(",", publicFields == null ? List.of("name") : publicFields.stream().filter(OPTIONAL_PUBLIC::contains).toList());
        Instant now = clock.instant();
        try {
            savepoints.isolate(() -> db.sql("INSERT INTO certificates (id, code, user_id, course_id, course_version, student_name, score, public_fields, issued_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
                    .params(Ids.uuid(), Ids.verificationCode(), user.id(), courseId, course.version(), user.displayName(), score, fields, Times.ts(now)).update());
        } catch (DuplicateKeyException ignored) { }
        return findForUser(user.id(), courseId).orElseThrow();
    }

    public void updatePublicFields(User user, String code, List<String> fields) {
        String f = String.join(",", fields.stream().filter(OPTIONAL_PUBLIC::contains).toList());
        int n = db.sql("UPDATE certificates SET public_fields = ? WHERE code = ? AND user_id = ?").params(f, code, user.id()).update();
        if (n == 0) throw ApiException.notFound("Certificado");
    }

    public Optional<Map<String, Object>> findForUser(String userId, String courseId) {
        return db.sql("SELECT code, course_id, course_version, student_name, score, public_fields, issued_at, revoked_at FROM certificates WHERE user_id = ? AND course_id = ?")
                .params(userId, courseId).query().listOfRows().stream().findFirst();
    }

    public List<Map<String, Object>> listForUser(String userId) {
        return db.sql("SELECT code, course_id, course_version, student_name, score, public_fields, issued_at, revoked_at FROM certificates WHERE user_id = ? ORDER BY issued_at")
                .param(userId).query().listOfRows();
    }

    /** Verificação pública: só campos mínimos e os escolhidos. */
    public Map<String, Object> verify(String code) {
        Map<String, Object> row = db.sql("SELECT code, course_id, course_version, student_name, score, public_fields, issued_at, revoked_at FROM certificates WHERE code = ?")
                .param(code == null ? "" : code.trim().toUpperCase()).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Certificado"));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("code", row.get("code"));
        out.put("valid", row.get("revoked_at") == null);
        out.put("courseId", row.get("course_id"));
        content.publishedDocument((String) row.get("course_id")).ifPresent(d -> out.put("courseTitle", d.path("title")));
        out.put("courseVersion", row.get("course_version"));
        out.put("issuedAt", row.get("issued_at"));
        out.put("nature", "educational");
        String fields = (String) row.get("public_fields");
        List<String> f = fields == null || fields.isBlank() ? List.of() : List.of(fields.split(","));
        if (f.contains("name")) out.put("studentName", row.get("student_name"));
        if (f.contains("score")) out.put("score", row.get("score"));
        return out;
    }
}
