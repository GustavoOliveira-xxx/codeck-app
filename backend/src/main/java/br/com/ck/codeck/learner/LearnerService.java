package br.com.ck.codeck.learner;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Cookies;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.gamification.XpService;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.User;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Identidade de estudante (learner) separada da conta e da sessão de navegador.
 * Visitantes do protótipo usam o cookie codeck_learner; ao entrar, o progresso desse navegador é adotado pela conta.
 */
@Service
public class LearnerService {
    private static final Logger log = LoggerFactory.getLogger(LearnerService.class);
    private final JdbcClient db;
    private final Clock clock;
    private final Cookies cookies;
    private final XpService xp;

    public LearnerService(JdbcClient db, Clock clock, Cookies cookies, XpService xp) {
        this.db = db; this.clock = clock; this.cookies = cookies; this.xp = xp;
    }

    public void createUserLearner(String learnerId, String userId) {
        db.sql("INSERT INTO learners (id, kind, user_id, created_at) VALUES (?, 'USER', ?, ?)")
                .params(learnerId, userId, Times.ts(clock.instant())).update();
    }

    /** Learner da requisição: o da conta autenticada ou, se permitido, o anônimo do cookie (criado sob demanda). */
    public String resolve(HttpServletRequest req, HttpServletResponse res, boolean allowAnonymous) {
        Optional<User> u = CurrentUser.get();
        if (u.isPresent()) return u.get().learnerId();
        if (!allowAnonymous) throw ApiException.unauthorized();
        Optional<String> cookie = Cookies.read(req, Cookies.LEARNER).filter(v -> v.length() <= 64 && v.matches("[A-Za-z0-9-]+"));
        if (cookie.isPresent()) {
            String id = cookie.get();
            // Cookie de um learner já adotado ou de conta não pode ser usado anonimamente.
            Optional<Map<String, Object>> row = db.sql("SELECT kind, adopted_by FROM learners WHERE id = ?").param(id).query().listOfRows().stream().findFirst();
            if (row.isEmpty() || ("ANON".equals(row.get().get("kind")) && row.get().get("adopted_by") == null)) {
                if (row.isEmpty()) insertAnon(id);
                return id;
            }
        }
        String id = Ids.uuid();
        insertAnon(id);
        cookies.set(res, Cookies.LEARNER, id, Duration.ofDays(365), true);
        return id;
    }

    private void insertAnon(String id) {
        db.sql("INSERT INTO learners (id, kind, created_at) VALUES (?, 'ANON', ?)").params(id, Times.ts(clock.instant())).update();
    }

    public void adoptAnonymous(User user, HttpServletRequest req, HttpServletResponse res) {
        Optional<String> anon = Cookies.read(req, Cookies.LEARNER);
        if (anon.isEmpty()) return;
        adopt(user, anon.get());
        cookies.clear(res, Cookies.LEARNER, true);
    }

    public record AdoptionResult(boolean adopted, int lessons, String reason) {}

    /**
     * Adota o progresso anônimo do cookie deste navegador. Idempotente: repetir não duplica nem sobrescreve
     * conclusões (uma aula concluída continua concluída). Recusa learners já adotados por outra conta ou de outra conta.
     */
    @Transactional
    public AdoptionResult adopt(User user, String anonId) {
        if (anonId == null || anonId.isBlank() || anonId.equals(user.learnerId())) return new AdoptionResult(false, 0, "same");
        Optional<Map<String, Object>> row = db.sql("SELECT kind, user_id, adopted_by FROM learners WHERE id = ?").param(anonId).query().listOfRows().stream().findFirst();
        if (row.isPresent()) {
            Object kind = row.get().get("kind");
            Object adoptedBy = row.get().get("adopted_by");
            if (!"ANON".equals(kind)) return new AdoptionResult(false, 0, "not_anonymous");
            if (adoptedBy != null && !user.id().equals(adoptedBy)) {
                log.warn("Adoção recusada: learner anônimo já pertence a outra conta");
                return new AdoptionResult(false, 0, "owned_by_other");
            }
        } else {
            // Learner do protótipo (antes da tabela learners): registra como anônimo para rastrear a adoção.
            db.sql("INSERT INTO learners (id, kind, created_at) VALUES (?, 'ANON', ?)").params(anonId, Times.ts(clock.instant())).update();
        }
        Instant now = clock.instant();
        List<Map<String, Object>> rows = db.sql("SELECT lesson_id, course_id, completed, completed_at, started_at, attempt_count, course_version, score, completed_via FROM lesson_progress WHERE learner_id = ?")
                .param(anonId).query().listOfRows();
        int moved = 0;
        for (Map<String, Object> r : rows) {
            String lessonId = (String) r.get("lesson_id");
            boolean completed = Boolean.TRUE.equals(asBool(r.get("completed")));
            int exists = db.sql("SELECT COUNT(*) FROM lesson_progress WHERE learner_id = ? AND lesson_id = ?").params(user.learnerId(), lessonId).query(Integer.class).single();
            if (exists == 0) {
                db.sql("""
                        INSERT INTO lesson_progress (learner_id, lesson_id, course_id, status, completed, completed_via, course_version, score, attempt_count, started_at, completed_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                        .params(user.learnerId(), lessonId, r.get("course_id"), completed ? "COMPLETED" : "IN_PROGRESS", completed,
                                completed ? (r.get("completed_via") == null ? "adopted" : r.get("completed_via")) : null,
                                r.get("course_version"), r.get("score"), r.get("attempt_count") == null ? 0 : r.get("attempt_count"),
                                r.get("started_at"), r.get("completed_at"), Times.ts(now)).update();
            } else if (completed) {
                // Nunca rebaixa: só promove para concluída se a conta ainda não tinha concluído.
                db.sql("UPDATE lesson_progress SET status = 'COMPLETED', completed = TRUE, completed_via = COALESCE(completed_via, 'adopted'), completed_at = COALESCE(completed_at, ?), updated_at = ? WHERE learner_id = ? AND lesson_id = ? AND completed = FALSE")
                        .params(r.get("completed_at"), Times.ts(now), user.learnerId(), lessonId).update();
            }
            if (completed) xp.award(user.learnerId(), "lesson:" + lessonId, "lesson", lessonId, now);
            moved++;
        }
        // Tentativas sem conflito de ID de evento passam para a conta.
        db.sql("""
                UPDATE attempts SET learner_id = ? WHERE learner_id = ? AND client_event_id NOT IN (
                  SELECT client_event_id FROM (SELECT client_event_id FROM attempts WHERE learner_id = ?) existing)""")
                .params(user.learnerId(), anonId, user.learnerId()).update();
        db.sql("DELETE FROM attempts WHERE learner_id = ?").param(anonId).update();
        db.sql("DELETE FROM lesson_progress WHERE learner_id = ?").param(anonId).update();
        db.sql("UPDATE learners SET adopted_by = ?, adopted_at = COALESCE(adopted_at, ?) WHERE id = ?").params(user.id(), Times.ts(now), anonId).update();
        db.sql("INSERT INTO enrollments (learner_id, course_id, enrolled_at, last_activity_at) SELECT ?, course_id, ?, ? FROM (SELECT DISTINCT course_id FROM lesson_progress WHERE learner_id = ? AND course_id IS NOT NULL) c WHERE NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.learner_id = ? AND e.course_id = c.course_id)")
                .params(user.learnerId(), Times.ts(now), Times.ts(now), user.learnerId(), user.learnerId()).update();
        return new AdoptionResult(true, moved, "ok");
    }

    private static Boolean asBool(Object o) {
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        return false;
    }
}
