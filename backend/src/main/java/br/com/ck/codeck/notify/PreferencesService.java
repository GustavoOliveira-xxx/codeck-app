package br.com.ck.codeck.notify;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Times;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.ZoneId;
import java.util.Optional;

@Service
public class PreferencesService {
    private final JdbcClient db;
    private final Clock clock;

    public PreferencesService(JdbcClient db, Clock clock) { this.db = db; this.clock = clock; }

    public record Preferences(String uiLocale, String timezone, boolean reducedMotion, boolean notifStudy, boolean notifStreak,
                              boolean notifReviews, boolean notifNewContent, String reminderTime, String quietStart, String quietEnd,
                              boolean emailEnabled, boolean pushEnabled) {}

    public void createDefaults(String userId, String locale, String timezone) {
        String tz = timezone != null && Times.validZone(timezone) ? timezone : "America/Sao_Paulo";
        db.sql("INSERT INTO preferences (user_id, ui_locale, timezone, updated_at) VALUES (?, ?, ?, ?)")
                .params(userId, "en".equals(locale) ? "en" : "pt-BR", tz, Times.ts(clock.instant())).update();
    }

    public Preferences get(String userId) {
        Optional<Preferences> p = db.sql("SELECT * FROM preferences WHERE user_id = ?").param(userId)
                .query((rs, i) -> new Preferences(rs.getString("ui_locale"), rs.getString("timezone"), rs.getBoolean("reduced_motion"),
                        rs.getBoolean("notif_study"), rs.getBoolean("notif_streak"), rs.getBoolean("notif_reviews"), rs.getBoolean("notif_new_content"),
                        rs.getString("reminder_time"), rs.getString("quiet_start"), rs.getString("quiet_end"), rs.getBoolean("email_enabled"),
                        rs.getBoolean("push_enabled"))).optional();
        if (p.isEmpty()) {
            createDefaults(userId, "pt-BR", null);
            return get(userId);
        }
        return p.get();
    }

    public String locale(String userId) {
        return db.sql("SELECT ui_locale FROM preferences WHERE user_id = ?").param(userId).query(String.class).optional().orElse("pt-BR");
    }

    public ZoneId zone(String userId) {
        return Times.zone(db.sql("SELECT timezone FROM preferences WHERE user_id = ?").param(userId).query(String.class).optional().orElse(null));
    }

    public Preferences update(String userId, Preferences p) {
        get(userId);
        if (!Times.validZone(p.timezone())) throw ApiException.badRequest("invalid_timezone", "Fuso horário inválido");
        for (String t : new String[]{p.reminderTime(), p.quietStart(), p.quietEnd()}) {
            if (t == null || !t.matches("^([01]\\d|2[0-3]):[0-5]\\d$")) throw ApiException.badRequest("invalid_time", "Horário inválido (use HH:mm)");
        }
        db.sql("""
                UPDATE preferences SET ui_locale = ?, timezone = ?, reduced_motion = ?, notif_study = ?, notif_streak = ?, notif_reviews = ?,
                  notif_new_content = ?, reminder_time = ?, quiet_start = ?, quiet_end = ?, email_enabled = ?, push_enabled = ?, updated_at = ?
                WHERE user_id = ?""")
                .params("en".equals(p.uiLocale()) ? "en" : "pt-BR", p.timezone(), p.reducedMotion(), p.notifStudy(), p.notifStreak(), p.notifReviews(),
                        p.notifNewContent(), p.reminderTime(), p.quietStart(), p.quietEnd(), p.emailEnabled(), p.pushEnabled(),
                        Times.ts(clock.instant()), userId).update();
        return get(userId);
    }
}
