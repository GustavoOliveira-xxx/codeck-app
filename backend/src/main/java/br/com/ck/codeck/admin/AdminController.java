package br.com.ck.codeck.admin;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.identity.Role;
import br.com.ck.codeck.identity.User;
import br.com.ck.codeck.identity.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

import java.time.Clock;
import java.time.Duration;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/admin")
@Tag(name = "Administração", description = "Indicadores agregados (sem dados pessoais) e papéis")
public class AdminController {
    private final JdbcClient db;
    private final Clock clock;
    private final UserRepository users;

    public AdminController(JdbcClient db, Clock clock, UserRepository users) { this.db = db; this.clock = clock; this.users = users; }

    @GetMapping("/metrics")
    @RequireRole({Role.EDITOR, Role.ADMIN})
    @Operation(summary = "Uso, evolução, erros recorrentes e qualidade do conteúdo (agregados)")
    public Map<String, Object> metrics() {
        var since7 = Times.ts(clock.instant().minus(Duration.ofDays(7)));
        var since30 = Times.ts(clock.instant().minus(Duration.ofDays(30)));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("users", users.count());
        m.put("activeLearners7d", db.sql("SELECT COUNT(DISTINCT learner_id) FROM attempts WHERE occurred_at >= ?").param(since7).query(Long.class).single());
        m.put("activeLearners30d", db.sql("SELECT COUNT(DISTINCT learner_id) FROM attempts WHERE occurred_at >= ?").param(since30).query(Long.class).single());
        m.put("attempts7d", db.sql("SELECT COUNT(*) FROM attempts WHERE occurred_at >= ?").param(since7).query(Long.class).single());
        m.put("lessonsCompleted", db.sql("SELECT COUNT(*) FROM lesson_progress WHERE completed = TRUE").query(Long.class).single());
        m.put("completionsByCourse", db.sql("SELECT course_id, COUNT(*) AS completed FROM lesson_progress WHERE completed = TRUE AND course_id IS NOT NULL GROUP BY course_id ORDER BY completed DESC").query().listOfRows());
        m.put("dailyAttempts", db.sql("SELECT CAST(occurred_at AS DATE) AS d, COUNT(*) AS attempts, SUM(CASE WHEN correct THEN 1 ELSE 0 END) AS correct FROM attempts WHERE occurred_at >= ? GROUP BY CAST(occurred_at AS DATE) ORDER BY d").param(since30).query().listOfRows());
        m.put("hardestExercises", db.sql("""
                SELECT course_id, exercise_id, COUNT(*) AS attempts, SUM(CASE WHEN correct THEN 1 ELSE 0 END) AS correct
                FROM attempts GROUP BY course_id, exercise_id HAVING COUNT(*) >= 5
                ORDER BY SUM(CASE WHEN correct THEN 1 ELSE 0 END) * 1.0 / COUNT(*), exercise_id LIMIT 15""").query().listOfRows());
        m.put("hintUsage", db.sql("SELECT course_id, SUM(hints_used) AS hints, COUNT(*) AS attempts FROM attempts GROUP BY course_id ORDER BY course_id").query().listOfRows());
        m.put("offlineAttempts", db.sql("SELECT COUNT(*) FROM attempts WHERE offline = TRUE").query(Long.class).single());
        m.put("certificates", db.sql("SELECT course_id, COUNT(*) AS issued FROM certificates GROUP BY course_id").query().listOfRows());
        return m;
    }

    @GetMapping("/users")
    @RequireRole(Role.ADMIN)
    public List<Map<String, Object>> list(@RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page) {
        return users.list(50, Math.max(0, page) * 50, q).stream().map(u -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", u.id());
            m.put("email", u.email());
            m.put("displayName", u.displayName());
            m.put("roles", u.roles());
            m.put("emailVerified", u.emailVerified());
            m.put("createdAt", u.createdAt());
            return m;
        }).toList();
    }

    public record RolesRequest(Set<Role> roles) {}

    @PutMapping("/users/{id}/roles")
    @RequireRole(Role.ADMIN)
    @Operation(summary = "Define papéis (STUDENT sempre presente). Um administrador não remove o próprio papel de ADMIN.")
    public Map<String, Object> roles(@PathVariable String id, @RequestBody RolesRequest r) {
        User me = CurrentUser.require();
        User target = users.findById(id).orElseThrow(() -> ApiException.notFound("Usuário"));
        EnumSet<Role> roles = r.roles() == null || r.roles().isEmpty() ? EnumSet.noneOf(Role.class) : EnumSet.copyOf(r.roles());
        roles.add(Role.STUDENT);
        if (me.id().equals(target.id()) && !roles.contains(Role.ADMIN)) throw ApiException.badRequest("self_demote", "Você não pode remover seu próprio papel de administrador");
        users.updateRoles(id, roles, clock.instant());
        db.sql("INSERT INTO audit_log (id, actor_id, action, target, details, created_at) VALUES (?, ?, 'user.roles', ?, ?, ?)")
                .params(Ids.uuid(), me.id(), id, UserRepository.formatRoles(roles), Times.ts(clock.instant())).update();
        return Map.of("id", id, "roles", roles);
    }

    @GetMapping("/audit")
    @RequireRole(Role.ADMIN)
    public List<Map<String, Object>> audit() {
        return db.sql("SELECT action, target, details, created_at FROM audit_log ORDER BY created_at DESC LIMIT 100").query().listOfRows();
    }
}
