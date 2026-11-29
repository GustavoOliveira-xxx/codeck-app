package br.com.ck.codeck.notify;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequireRole
@Tag(name = "Notificações", description = "Sinalização no app e inscrição Web Push")
public class NotificationController {
    private final JdbcClient db;
    private final Clock clock;
    private final CodeckProperties props;
    private final NotificationService service;

    public NotificationController(JdbcClient db, Clock clock, CodeckProperties props, NotificationService service) {
        this.db = db; this.clock = clock; this.props = props; this.service = service;
    }

    public record Subscription(String endpoint, Keys keys) { public record Keys(String p256dh, String auth) {} }

    @GetMapping("/notifications")
    public Map<String, Object> list() {
        String uid = CurrentUser.require().id();
        List<Map<String, Object>> items = db.sql("SELECT id, kind, params_json, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30")
                .param(uid).query().listOfRows().stream().map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>(r);
                    m.put("params", Json.read((String) r.get("params_json")));
                    m.remove("params_json");
                    return m;
                }).toList();
        int unread = db.sql("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL").param(uid).query(Integer.class).single();
        return Map.of("items", items, "unread", unread);
    }

    @PostMapping("/notifications/read-all")
    public ResponseEntity<Void> readAll() {
        db.sql("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL").params(Times.ts(clock.instant()), CurrentUser.require().id()).update();
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/notifications/check")
    @Operation(summary = "Avalia lembretes agora para a conta (usado ao abrir o app)")
    public Map<String, Object> check() {
        String uid = CurrentUser.require().id();
        db.sql("SELECT p.*, u.learner_id FROM preferences p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?").param(uid).query().listOfRows()
                .forEach(r -> service.evaluate(r, clock.instant()));
        return list();
    }

    @GetMapping("/push/config")
    @Operation(summary = "Chave pública VAPID (vazia quando Web Push não está configurado)")
    public Map<String, Object> pushConfig() {
        return Map.of("enabled", service.pushEnabled(), "publicKey", service.pushEnabled() ? props.push().vapidPublicKey() : "");
    }

    @PostMapping("/push/subscriptions")
    public ResponseEntity<Void> subscribe(@RequestBody Subscription s) {
        if (s.endpoint() == null || !s.endpoint().startsWith("https://") || s.endpoint().length() > 600 || s.keys() == null || s.keys().p256dh() == null || s.keys().auth() == null)
            throw ApiException.badRequest("invalid_subscription", "Inscrição inválida");
        String uid = CurrentUser.require().id();
        String id = Ids.sha256(s.endpoint());
        db.sql("DELETE FROM push_subscriptions WHERE id = ?").param(id).update();
        db.sql("INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth_secret, created_at) VALUES (?, ?, ?, ?, ?, ?)")
                .params(id, uid, s.endpoint(), s.keys().p256dh(), s.keys().auth(), Times.ts(clock.instant())).update();
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/push/subscriptions")
    public ResponseEntity<Void> unsubscribe() {
        db.sql("DELETE FROM push_subscriptions WHERE user_id = ?").param(CurrentUser.require().id()).update();
        return ResponseEntity.noContent().build();
    }
}
