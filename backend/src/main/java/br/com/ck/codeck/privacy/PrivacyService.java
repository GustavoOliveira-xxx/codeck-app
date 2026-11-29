package br.com.ck.codeck.privacy;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.identity.SessionService;
import br.com.ck.codeck.identity.User;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Exportação legível e exclusão controlada (exigem autenticação recente).
 * Exclusão: remove conta, identidades externas, sessões (todas revogadas), progresso, tentativas, XP, ofensiva,
 * conquistas, links compartilhados (deixam de funcionar), certificados (a verificação pública passa a "não encontrado"),
 * preferências, notificações e pedidos da demo. Fica apenas um registro de auditoria com o hash do id, sem dados pessoais.
 */
@Service
public class PrivacyService {
    private static final List<String> BY_LEARNER = List.of("lesson_progress", "attempts", "mastery", "review_items", "practice_sessions",
            "sync_events", "xp_events", "activity_days", "achievements", "enrollments");
    private static final List<String> BY_USER = List.of("sessions", "auth_tokens", "user_identities", "learner_profiles", "preferences",
            "share_links", "certificates", "diagnostic_states", "notifications", "push_subscriptions", "demo_enrollments");

    private final JdbcClient db;
    private final Clock clock;
    private final SessionService sessions;

    public PrivacyService(JdbcClient db, Clock clock, SessionService sessions) {
        this.db = db; this.clock = clock; this.sessions = sessions;
    }

    public void requireRecentAuth() {
        var s = br.com.ck.codeck.identity.CurrentUser.session().orElseThrow(ApiException::unauthorized);
        if (!sessions.recentlyAuthenticated(s.authAt())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "reauth_required", "Confirme sua senha para continuar");
        }
    }

    public Map<String, Object> export(User u) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("exportedAt", clock.instant().toString());
        out.put("format", "CodeCK export v1");
        Map<String, Object> account = new LinkedHashMap<>();
        account.put("id", u.id());
        account.put("email", u.email());
        account.put("displayName", u.displayName());
        account.put("roles", u.roles());
        account.put("createdAt", u.createdAt());
        account.put("minor", u.minor());
        account.put("termsAcceptedAt", u.termsAcceptedAt());
        out.put("account", account);
        out.put("identities", db.sql("SELECT provider, email, created_at FROM user_identities WHERE user_id = ?").param(u.id()).query().listOfRows());
        out.put("profile", db.sql("SELECT experience, goal, interests, known_languages, difficulties, start_choice, onboarded_at FROM learner_profiles WHERE user_id = ?").param(u.id()).query().listOfRows());
        out.put("preferences", db.sql("SELECT * FROM preferences WHERE user_id = ?").param(u.id()).query().listOfRows());
        out.put("lessonProgress", db.sql("SELECT lesson_id, course_id, status, completed, score, attempt_count, started_at, completed_at FROM lesson_progress WHERE learner_id = ?").param(u.learnerId()).query().listOfRows());
        out.put("attempts", db.sql("SELECT course_id, lesson_id, exercise_id, mode, correct, hints_used, offline, occurred_at FROM attempts WHERE learner_id = ? ORDER BY occurred_at").param(u.learnerId()).query().listOfRows());
        out.put("xp", db.sql("SELECT amount, reason, ref, occurred_at FROM xp_events WHERE learner_id = ? ORDER BY occurred_at").param(u.learnerId()).query().listOfRows());
        out.put("activityDays", db.sql("SELECT activity_day FROM activity_days WHERE learner_id = ? ORDER BY activity_day").param(u.learnerId()).query().listOfRows());
        out.put("achievements", db.sql("SELECT code, awarded_at FROM achievements WHERE learner_id = ?").param(u.learnerId()).query().listOfRows());
        out.put("mastery", db.sql("SELECT competency_id, course_id, correct_count, wrong_count, confidence, last_practiced_at FROM mastery WHERE learner_id = ?").param(u.learnerId()).query().listOfRows());
        out.put("certificates", db.sql("SELECT code, course_id, course_version, issued_at, public_fields FROM certificates WHERE user_id = ?").param(u.id()).query().listOfRows());
        out.put("shareLinks", db.sql("SELECT id, kind, ref, created_at, revoked_at FROM share_links WHERE user_id = ?").param(u.id()).query().listOfRows());
        out.put("demoOrders", db.sql("SELECT id, status, total_cents, created_at FROM demo_orders WHERE user_id = ?").param(u.id()).query().listOfRows());
        return out;
    }

    @Transactional
    public void delete(User u, String confirmation) {
        if (!"EXCLUIR".equals(confirmation) && !"DELETE".equals(confirmation)) {
            throw ApiException.badRequest("confirmation_required", "Digite EXCLUIR (ou DELETE) para confirmar");
        }
        requireRecentAuth();
        for (String t : BY_LEARNER) db.sql("DELETE FROM " + t + " WHERE learner_id = ?").param(u.learnerId()).update();
        for (String t : BY_USER) db.sql("DELETE FROM " + t + " WHERE user_id = ?").param(u.id()).update();
        db.sql("DELETE FROM demo_order_items WHERE order_id IN (SELECT id FROM demo_orders WHERE user_id = ?)").param(u.id()).update();
        db.sql("DELETE FROM demo_refunds WHERE payment_id IN (SELECT p.id FROM demo_payments p JOIN demo_orders o ON o.id = p.order_id WHERE o.user_id = ?)").param(u.id()).update();
        db.sql("DELETE FROM demo_payments WHERE order_id IN (SELECT id FROM demo_orders WHERE user_id = ?)").param(u.id()).update();
        db.sql("DELETE FROM demo_orders WHERE user_id = ?").param(u.id()).update();
        db.sql("DELETE FROM learners WHERE id = ? OR user_id = ? OR adopted_by = ?").params(u.learnerId(), u.id(), u.id()).update();
        db.sql("DELETE FROM users WHERE id = ?").param(u.id()).update();
        Instant now = clock.instant();
        db.sql("INSERT INTO audit_log (id, actor_id, action, target, created_at) VALUES (?, NULL, 'account.delete', ?, ?)")
                .params(Ids.uuid(), Ids.sha256(u.id()), Times.ts(now)).update();
    }
}
