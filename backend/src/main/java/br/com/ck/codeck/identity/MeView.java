package br.com.ck.codeck.identity;

import br.com.ck.codeck.notify.PreferencesService;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class MeView {
    private final PreferencesService preferences;
    private final JdbcClient db;

    public MeView(PreferencesService preferences, JdbcClient db) { this.preferences = preferences; this.db = db; }

    public Map<String, Object> of(User u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("authenticated", true);
        m.put("id", u.id());
        m.put("email", u.email());
        m.put("displayName", u.displayName());
        m.put("roles", u.roles());
        m.put("emailVerified", u.emailVerified());
        m.put("hasPassword", u.passwordHash() != null);
        m.put("consentRequired", u.termsAcceptedAt() == null);
        m.put("minor", u.minor());
        Boolean onboarded = db.sql("SELECT onboarded_at IS NOT NULL FROM learner_profiles WHERE user_id = ?").param(u.id()).query(Boolean.class).optional().orElse(false);
        m.put("onboarded", onboarded);
        m.put("preferences", preferences.get(u.id()));
        return m;
    }
}
