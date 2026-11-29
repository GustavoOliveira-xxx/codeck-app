package br.com.ck.codeck.support;

import br.com.ck.codeck.common.RateLimiter;
import br.com.ck.codeck.identity.Mailer;
import br.com.ck.codeck.identity.OutboxMailer;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTest {
    @Autowired protected MockMvc mvc;
    @Autowired protected Mailer mailer;
    @Autowired protected JdbcClient db;
    @Autowired protected RateLimiter limiter;

    @BeforeEach
    void resetLimits() { limiter.clearAll(); }

    protected Client client() { return new Client(mvc); }

    protected static String uniqueEmail() { return "t-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com"; }

    protected Map<String, Object> registration(String email) {
        return Map.of("email", email, "password", "senha-muito-boa-1", "displayName", "Teste", "locale", "pt-BR",
                "timezone", "America/Sao_Paulo", "acceptTerms", true, "ageGroup", "adult", "guardianConsent", false);
    }

    protected String lastToken(String email) {
        List<OutboxMailer.Message> msgs = ((OutboxMailer) mailer).messages();
        for (int i = msgs.size() - 1; i >= 0; i--) {
            if (msgs.get(i).to().equals(email)) {
                Matcher m = Pattern.compile("token=([A-Za-z0-9_-]+)").matcher(msgs.get(i).body());
                if (m.find()) return m.group(1);
            }
        }
        throw new AssertionError("sem e-mail para " + email);
    }

    /** Cadastra, verifica o e-mail e devolve um cliente autenticado. */
    protected Client signedUp(String email) {
        Client c = client();
        assertThat(c.post("/api/auth/register", registration(email)).status()).isEqualTo(202);
        Client.Res v = c.post("/api/auth/verify-email", Map.of("token", lastToken(email)));
        assertThat(v.status()).isEqualTo(200);
        return c;
    }

    protected Client login(String email, String password) {
        Client c = client();
        assertThat(c.post("/api/auth/login", Map.of("email", email, "password", password)).status()).isEqualTo(200);
        return c;
    }

    protected JsonNode me(Client c) { return c.get("/api/auth/me").json(); }
}
