package br.com.ck.codeck.notify;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.gamification.StreakService;
import br.com.ck.codeck.progress.ReviewService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;

/**
 * Lembretes por preferência (estudo, ofensiva, revisões, novos conteúdos), no fuso da conta, respeitando horários
 * silenciosos e com deduplicação por chave (um lembrete de cada tipo por dia). Sinalização dentro do app sempre;
 * Web Push quando o estudante ativou e as chaves VAPID estão configuradas.
 */
@Service
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;
    private final StreakService streaks;
    private final ReviewService reviews;
    private final WebPushSender push;

    public NotificationService(JdbcClient db, Clock clock, StreakService streaks, ReviewService reviews, CodeckProperties props, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock; this.streaks = streaks; this.reviews = reviews;
        WebPushSender p = null;
        if (props.push().enabled()) {
            try { p = new WebPushSender(props.push().vapidPublicKey(), props.push().vapidPrivateKey(), props.push().subject()); }
            catch (Exception e) { log.warn("Chaves VAPID inválidas; Web Push desativado"); }
        }
        this.push = p;
    }

    public boolean pushEnabled() { return push != null; }

    static boolean inQuiet(LocalTime now, LocalTime start, LocalTime end) {
        if (start.equals(end)) return false;
        return start.isBefore(end) ? !now.isBefore(start) && now.isBefore(end) : !now.isBefore(start) || now.isBefore(end);
    }

    @Scheduled(fixedDelay = 900_000, initialDelay = 120_000)
    public void tick() {
        Instant now = clock.instant();
        int offset = 0;
        while (true) {
            List<Map<String, Object>> rows = db.sql("""
                    SELECT p.*, u.learner_id FROM preferences p JOIN users u ON u.id = p.user_id
                    WHERE u.email_verified = TRUE ORDER BY p.user_id LIMIT 500 OFFSET ?""").param(offset).query().listOfRows();
            if (rows.isEmpty()) break;
            for (Map<String, Object> r : rows) {
                try { evaluate(r, now); } catch (Exception e) { log.debug("Falha ao avaliar lembretes: {}", e.getClass().getSimpleName()); }
            }
            offset += rows.size();
        }
        deliverPush();
    }

    void evaluate(Map<String, Object> p, Instant now) {
        String userId = (String) p.get("user_id");
        String learner = (String) p.get("learner_id");
        ZoneId zone = Times.zone((String) p.get("timezone"));
        ZonedDateTime local = now.atZone(zone);
        LocalTime t = local.toLocalTime();
        if (inQuiet(t, LocalTime.parse((String) p.get("quiet_start")), LocalTime.parse((String) p.get("quiet_end")))) return;
        LocalDate day = local.toLocalDate();
        var streak = streaks.get(learner, zone);
        LocalTime reminder = LocalTime.parse((String) p.get("reminder_time"));
        if (bool(p.get("notif_study")) && !streak.studiedToday() && !t.isBefore(reminder)) create(userId, "study", "study:" + day, Map.of());
        if (bool(p.get("notif_streak")) && streak.current() > 0 && !streak.studiedToday() && t.getHour() >= 20) create(userId, "streak", "streak:" + day, Map.of("current", streak.current()));
        if (bool(p.get("notif_reviews"))) {
            int due = reviews.dueCount(learner);
            if (due > 0 && !t.isBefore(reminder.minusHours(2))) create(userId, "reviews", "reviews:" + day, Map.of("count", due));
        }
    }

    /** Novos conteúdos: avisa quem segue o curso e ativou a preferência. */
    public void announceContent(String courseId, int version) {
        db.sql("SELECT u.id FROM enrollments e JOIN users u ON u.learner_id = e.learner_id JOIN preferences p ON p.user_id = u.id WHERE e.course_id = ? AND p.notif_new_content = TRUE")
                .param(courseId).query(String.class).list()
                .forEach(uid -> create(uid, "new_content", "content:" + courseId + ":" + version, Map.of("courseId", courseId, "version", version)));
    }

    public boolean create(String userId, String kind, String dedupeKey, Map<String, Object> params) {
        Integer exists = db.sql("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND dedupe_key = ?").params(userId, dedupeKey).query(Integer.class).single();
        if (exists > 0) return false;
        try {
            savepoints.isolate(() -> db.sql("INSERT INTO notifications (id, user_id, kind, dedupe_key, params_json, created_at) VALUES (?, ?, ?, ?, ?, ?)")
                    .params(Ids.uuid(), userId, kind, dedupeKey, Json.write(params), Times.ts(clock.instant())).update());
            return true;
        } catch (DuplicateKeyException e) {
            return false;
        }
    }

    void deliverPush() {
        if (push == null) return;
        List<Map<String, Object>> pending = db.sql("""
                SELECT n.id, n.user_id, n.kind, n.params_json FROM notifications n JOIN preferences p ON p.user_id = n.user_id
                WHERE n.pushed_at IS NULL AND n.read_at IS NULL AND p.push_enabled = TRUE ORDER BY n.created_at LIMIT 200""").query().listOfRows();
        for (Map<String, Object> n : pending) {
            List<Map<String, Object>> subs = db.sql("SELECT id, endpoint, p256dh, auth_secret FROM push_subscriptions WHERE user_id = ?").param(n.get("user_id")).query().listOfRows();
            for (Map<String, Object> s : subs) {
                try {
                    int code = push.send((String) s.get("endpoint"), (String) s.get("p256dh"), (String) s.get("auth_secret"),
                            Json.write(Map.of("kind", n.get("kind"), "params", Json.read((String) n.get("params_json")))));
                    if (code == 404 || code == 410) db.sql("DELETE FROM push_subscriptions WHERE id = ?").param(s.get("id")).update();
                } catch (Exception e) {
                    log.debug("Falha no envio push: {}", e.getClass().getSimpleName());
                }
            }
            db.sql("UPDATE notifications SET pushed_at = ? WHERE id = ?").params(Times.ts(clock.instant()), n.get("id")).update();
        }
    }

    private static boolean bool(Object o) { return o instanceof Boolean b ? b : o instanceof Number n && n.intValue() != 0; }
}
