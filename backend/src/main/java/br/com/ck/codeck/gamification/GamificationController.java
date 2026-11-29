package br.com.ck.codeck.gamification;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.identity.User;
import br.com.ck.codeck.notify.PreferencesService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.HtmlUtils;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@Tag(name = "Recompensas", description = "XP, ofensiva, conquistas, compartilhamento voluntário e certificados")
public class GamificationController {
    private final XpService xp;
    private final StreakService streaks;
    private final AchievementService achievements;
    private final CertificateService certificates;
    private final ContentService content;
    private final PreferencesService preferences;
    private final JdbcClient db;
    private final Clock clock;

    public GamificationController(XpService xp, StreakService streaks, AchievementService achievements, CertificateService certificates,
                                  ContentService content, PreferencesService preferences, JdbcClient db, Clock clock) {
        this.xp = xp; this.streaks = streaks; this.achievements = achievements; this.certificates = certificates;
        this.content = content; this.preferences = preferences; this.db = db; this.clock = clock;
    }

    public record ShareRequest(String kind, String ref, boolean showName) {}
    public record CertificateRequest(String courseId, List<String> publicFields) {}
    public record FieldsRequest(List<String> publicFields) {}

    @GetMapping("/me/rewards")
    @RequireRole
    @Operation(summary = "XP total, ofensiva (atual, recorde, proteções, dias protegidos) e conquistas")
    public Map<String, Object> rewards() {
        User u = CurrentUser.require();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalXp", xp.total(u.learnerId()));
        m.put("streak", streaks.get(u.learnerId(), preferences.zone(u.id())));
        m.put("achievements", achievements.list(u.learnerId()));
        m.put("allAchievements", AchievementService.CODES);
        m.put("shares", db.sql("SELECT id, kind, ref, created_at, revoked_at FROM share_links WHERE user_id = ? ORDER BY created_at DESC").param(u.id()).query().listOfRows());
        return m;
    }

    @PostMapping("/me/shares")
    @RequireRole
    @Operation(summary = "Cria link individual e revogável para uma conquista ou certificado (conteúdo mínimo)")
    public Map<String, Object> share(@RequestBody ShareRequest r) {
        User u = CurrentUser.require();
        if ("achievement".equals(r.kind())) {
            if (!achievements.has(u.learnerId(), r.ref())) throw ApiException.notFound("Conquista");
        } else if ("certificate".equals(r.kind())) {
            if (certificates.listForUser(u.id()).stream().noneMatch(c -> r.ref().equals(c.get("code")))) throw ApiException.notFound("Certificado");
        } else throw ApiException.badRequest("invalid_kind", "kind: achievement ou certificate");
        String id = Ids.shortToken(18);
        db.sql("INSERT INTO share_links (id, user_id, kind, ref, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)")
                .params(id, u.id(), r.kind(), r.ref(), r.showName() ? firstName(u.displayName()) : null, Times.ts(clock.instant())).update();
        return Map.of("id", id, "path", "/c/" + id);
    }

    @DeleteMapping("/me/shares/{id}")
    @RequireRole
    @Operation(summary = "Revoga um link compartilhado")
    public ResponseEntity<Void> revokeShare(@PathVariable String id) {
        int n = db.sql("UPDATE share_links SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL").params(Times.ts(clock.instant()), id, CurrentUser.require().id()).update();
        return n > 0 ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }

    @GetMapping("/public/shares/{id}")
    @Operation(summary = "Leitura pública de um card compartilhado (só conquista/certificado, data e primeiro nome se autorizado)")
    public Map<String, Object> publicShare(@PathVariable String id) {
        Map<String, Object> row = findShare(id);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", row.get("kind"));
        m.put("ref", row.get("ref"));
        if (row.get("display_name") != null) m.put("name", row.get("display_name"));
        m.put("createdAt", row.get("created_at"));
        if ("certificate".equals(row.get("kind"))) m.put("certificate", certificates.verify((String) row.get("ref")));
        return m;
    }

    @GetMapping(value = "/public/shares/{id}/card.svg", produces = "image/svg+xml")
    @Operation(summary = "Card SVG do item compartilhado")
    public ResponseEntity<String> card(@PathVariable String id) {
        Map<String, Object> row = findShare(id);
        String title = "achievement".equals(row.get("kind")) ? "Conquista: " + row.get("ref") : "Certificado " + row.get("ref");
        String name = row.get("display_name") == null ? "Estudante CodeCK" : (String) row.get("display_name");
        String svg = """
                <svg xmlns="http://www.w3.org/2000/svg" width="600" height="315" viewBox="0 0 600 315" role="img" aria-label="%s">
                <rect width="600" height="315" rx="24" fill="#1a0b2e"/><rect x="12" y="12" width="576" height="291" rx="18" fill="none" stroke="#f2b705" stroke-width="3"/>
                <text x="40" y="80" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#f2b705">CodeCK</text>
                <text x="40" y="160" font-family="Arial, sans-serif" font-size="26" fill="#ffffff">%s</text>
                <text x="40" y="210" font-family="Arial, sans-serif" font-size="20" fill="#d9c8ff">%s</text>
                <text x="40" y="270" font-family="Arial, sans-serif" font-size="14" fill="#b9a6e0">Conscious Knowledge · plataforma educacional gratuita</text></svg>"""
                .formatted(HtmlUtils.htmlEscape(title), HtmlUtils.htmlEscape(title), HtmlUtils.htmlEscape(name));
        return ResponseEntity.ok().contentType(MediaType.valueOf("image/svg+xml")).body(svg);
    }

    private Map<String, Object> findShare(String id) {
        return db.sql("SELECT kind, ref, display_name, created_at FROM share_links WHERE id = ? AND revoked_at IS NULL").param(id)
                .query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Link"));
    }

    private static String firstName(String n) { return n == null ? null : n.trim().split("\\s+")[0]; }

    @GetMapping("/me/certificates")
    @RequireRole
    @Operation(summary = "Certificados emitidos e elegibilidade por curso seguido")
    public Map<String, Object> myCertificates() {
        User u = CurrentUser.require();
        List<Map<String, Object>> eligibility = content.publishedCourses().stream().filter(c -> c.complete()).map(c -> {
            var e = certificates.eligibility(u.learnerId(), c);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("courseId", c.id());
            m.put("title", c.doc().get("title"));
            m.put("eligible", e.eligible());
            m.put("missing", e.missing());
            return m;
        }).toList();
        return Map.of("certificates", certificates.listForUser(u.id()), "eligibility", eligibility);
    }

    @PostMapping("/me/certificates")
    @RequireRole
    @Operation(summary = "Emite o certificado (curso completo, atividades obrigatórias e avaliação final aprovada)")
    public Map<String, Object> issue(@RequestBody CertificateRequest r) {
        User u = CurrentUser.require();
        Map<String, Object> cert = certificates.issue(u, r.courseId(), r.publicFields());
        achievements.evaluate(u.learnerId(), streaks.get(u.learnerId(), preferences.zone(u.id())).best());
        return cert;
    }

    @PutMapping("/me/certificates/{code}/public-fields")
    @RequireRole
    @Operation(summary = "Escolhe os campos opcionais da verificação pública (name, score)")
    public ResponseEntity<Void> fields(@PathVariable String code, @RequestBody FieldsRequest r) {
        certificates.updatePublicFields(CurrentUser.require(), code, r.publicFields() == null ? List.of() : r.publicFields());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/public/certificates/{code}")
    @Operation(summary = "Verificação pública de certificado: só campos mínimos e os escolhidos pelo estudante")
    public Map<String, Object> verify(@PathVariable String code) { return certificates.verify(code); }
}
