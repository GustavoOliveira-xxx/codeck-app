package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.Cookies;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Sessões de navegador separadas da identidade do estudante. O cookie guarda um token aleatório;
 * o banco guarda só o hash SHA-256 (vazamento do banco não permite sequestrar sessões).
 */
@Service
public class SessionService {
    private final JdbcClient db;
    private final Clock clock;
    private final Cookies cookies;
    private final CodeckProperties props;

    public SessionService(JdbcClient db, Clock clock, Cookies cookies, CodeckProperties props) {
        this.db = db; this.clock = clock; this.cookies = cookies; this.props = props;
    }

    public record ActiveSession(String id, String userId, Instant createdAt, Instant lastSeenAt, Instant authAt, String userAgent) {}

    public String create(String userId, String userAgent, HttpServletResponse res) {
        String token = Ids.token();
        Instant now = clock.instant();
        Duration ttl = Duration.ofDays(props.session().ttlDays());
        db.sql("INSERT INTO sessions (id, user_id, created_at, last_seen_at, auth_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)")
                .params(Ids.sha256(token), userId, Times.ts(now), Times.ts(now), Times.ts(now), Times.ts(now.plus(ttl)), truncate(userAgent))
                .update();
        cookies.set(res, Cookies.SESSION, token, ttl, true);
        return Ids.sha256(token);
    }

    public record AuthenticatedSession(User user, CurrentUser.SessionInfo info, Instant lastSeenAt) {}

    public Optional<AuthenticatedSession> resolve(String token) {
        Instant now = clock.instant();
        Optional<AuthenticatedSession> s = db.sql("""
                SELECT u.*, s.id AS session_id, s.auth_at, s.last_seen_at
                FROM sessions s JOIN users u ON u.id = s.user_id
                WHERE s.id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
                """)
                .params(Ids.sha256(token), Times.ts(now))
                .query((rs, i) -> new AuthenticatedSession(UserRepository.MAPPER.mapRow(rs, i),
                        new CurrentUser.SessionInfo(rs.getString("session_id"), Times.instant(rs.getTimestamp("auth_at"))),
                        Times.instant(rs.getTimestamp("last_seen_at"))))
                .optional();
        s.ifPresent(x -> {
            if (x.lastSeenAt() == null || Duration.between(x.lastSeenAt(), now).toMinutes() >= 5) {
                db.sql("UPDATE sessions SET last_seen_at = ? WHERE id = ?").params(Times.ts(now), x.info().id()).update();
            }
        });
        return s;
    }

    public void touchAuth(String sessionId) {
        db.sql("UPDATE sessions SET auth_at = ? WHERE id = ?").params(Times.ts(clock.instant()), sessionId).update();
    }

    public boolean recentlyAuthenticated(Instant authAt) {
        return authAt != null && Duration.between(authAt, clock.instant()).toMinutes() < props.session().recentAuthMinutes();
    }

    public List<ActiveSession> listForUser(String userId) {
        return db.sql("SELECT * FROM sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY last_seen_at DESC")
                .params(userId, Times.ts(clock.instant()))
                .query((rs, i) -> new ActiveSession(rs.getString("id"), rs.getString("user_id"), Times.instant(rs.getTimestamp("created_at")),
                        Times.instant(rs.getTimestamp("last_seen_at")), Times.instant(rs.getTimestamp("auth_at")), rs.getString("user_agent")))
                .list();
    }

    public void revoke(String sessionId) {
        db.sql("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").params(Times.ts(clock.instant()), sessionId).update();
    }

    /** Revoga uma sessão somente se pertencer ao usuário (impede revogar sessões alheias). */
    public boolean revokeOwned(String userId, String sessionId) {
        return db.sql("UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
                .params(Times.ts(clock.instant()), sessionId, userId).update() > 0;
    }

    public void revokeAll(String userId, String exceptSessionId) {
        db.sql("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND id <> ?")
                .params(Times.ts(clock.instant()), userId, exceptSessionId == null ? "" : exceptSessionId).update();
    }

    public void deleteAll(String userId) {
        db.sql("DELETE FROM sessions WHERE user_id = ?").param(userId).update();
    }

    private static String truncate(String ua) {
        if (ua == null) return null;
        return ua.length() > 200 ? ua.substring(0, 200) : ua;
    }

    public Map<String, Object> describe(ActiveSession s, String currentId) {
        return Map.of("id", s.id(), "createdAt", s.createdAt(), "lastSeenAt", s.lastSeenAt(),
                "userAgent", s.userAgent() == null ? "" : s.userAgent(), "current", s.id().equals(currentId));
    }
}
