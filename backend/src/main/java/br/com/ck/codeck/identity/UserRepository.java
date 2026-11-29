package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.Times;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Repository
public class UserRepository {
    private final JdbcClient db;

    public UserRepository(JdbcClient db) { this.db = db; }

    static final RowMapper<User> MAPPER = (rs, i) -> new User(
            rs.getString("id"), rs.getString("email"), rs.getBoolean("email_verified"), rs.getString("password_hash"),
            rs.getString("display_name"), parseRoles(rs.getString("roles")), rs.getString("learner_id"), rs.getBoolean("minor"),
            Times.instant(rs.getTimestamp("guardian_consent_at")), Times.instant(rs.getTimestamp("terms_accepted_at")),
            rs.getInt("failed_logins"), Times.instant(rs.getTimestamp("locked_until")), Times.instant(rs.getTimestamp("created_at")));

    public static Set<Role> parseRoles(String s) {
        if (s == null || s.isBlank()) return EnumSet.of(Role.STUDENT);
        EnumSet<Role> set = EnumSet.noneOf(Role.class);
        Arrays.stream(s.split(",")).map(String::trim).filter(x -> !x.isEmpty()).forEach(x -> set.add(Role.valueOf(x)));
        return set;
    }

    public static String formatRoles(Set<Role> roles) {
        return roles.stream().sorted().map(Enum::name).collect(Collectors.joining(","));
    }

    public static String normalizeEmail(String email) { return email == null ? null : email.trim().toLowerCase(Locale.ROOT); }

    public Optional<User> findById(String id) {
        return db.sql("SELECT * FROM users WHERE id = ?").param(id).query(MAPPER).optional();
    }

    public Optional<User> findByEmail(String email) {
        return db.sql("SELECT * FROM users WHERE email = ?").param(normalizeEmail(email)).query(MAPPER).optional();
    }

    public Optional<User> findByLearner(String learnerId) {
        return db.sql("SELECT * FROM users WHERE learner_id = ?").param(learnerId).query(MAPPER).optional();
    }

    public void insert(User u, Instant now) {
        db.sql("""
                INSERT INTO users (id, email, email_verified, password_hash, display_name, roles, learner_id, minor,
                  guardian_consent_at, terms_accepted_at, failed_logins, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)""")
                .params(u.id(), normalizeEmail(u.email()), u.emailVerified(), u.passwordHash(), u.displayName(), formatRoles(u.roles()),
                        u.learnerId(), u.minor(), Times.ts(u.guardianConsentAt()), Times.ts(u.termsAcceptedAt()), Times.ts(now), Times.ts(now))
                .update();
    }

    public void markVerified(String id, Instant now) {
        db.sql("UPDATE users SET email_verified = TRUE, updated_at = ? WHERE id = ?").params(Times.ts(now), id).update();
    }

    public void setPassword(String id, String hash, Instant now) {
        db.sql("UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL, updated_at = ? WHERE id = ?")
                .params(hash, Times.ts(now), id).update();
    }

    public void recordFailedLogin(String id, int failed, Instant lockedUntil, Instant now) {
        db.sql("UPDATE users SET failed_logins = ?, locked_until = ?, updated_at = ? WHERE id = ?")
                .params(failed, Times.ts(lockedUntil), Times.ts(now), id).update();
    }

    public void resetFailedLogins(String id) {
        db.sql("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?").param(id).update();
    }

    public void updateDisplayName(String id, String name, Instant now) {
        db.sql("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?").params(name, Times.ts(now), id).update();
    }

    public void updateRoles(String id, Set<Role> roles, Instant now) {
        db.sql("UPDATE users SET roles = ?, updated_at = ? WHERE id = ?").params(formatRoles(roles), Times.ts(now), id).update();
    }

    public List<User> list(int limit, int offset, String query) {
        if (query != null && !query.isBlank()) {
            return db.sql("SELECT * FROM users WHERE email LIKE ? OR display_name LIKE ? ORDER BY created_at DESC LIMIT ? OFFSET ?")
                    .params("%" + query.trim().toLowerCase(Locale.ROOT) + "%", "%" + query.trim() + "%", limit, offset).query(MAPPER).list();
        }
        return db.sql("SELECT * FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?").params(limit, offset).query(MAPPER).list();
    }

    public void delete(String id) {
        db.sql("DELETE FROM users WHERE id = ?").param(id).update();
    }

    public long count() {
        return db.sql("SELECT COUNT(*) FROM users").query(Long.class).single();
    }
}
