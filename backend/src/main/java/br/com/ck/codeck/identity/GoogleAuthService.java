package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.learner.LearnerService;
import br.com.ck.codeck.notify.PreferencesService;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.EnumSet;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Login Google por OpenID Connect (authorization code + PKCE). O ID token é validado no servidor.
 * Vinculação: identidade existente entra direto; e-mail verificado pelo Google vincula à conta com o mesmo e-mail.
 * Se a conta local ainda não tinha o e-mail confirmado, a senha local é invalidada e as sessões revogadas
 * (evita sequestro por pré-cadastro com e-mail alheio).
 */
@Service
public class GoogleAuthService {
    private static final Logger log = LoggerFactory.getLogger(GoogleAuthService.class);
    private record Pending(String nonce, String verifier, Instant createdAt) {}

    private final CodeckProperties props;
    private final Clock clock;
    private final JdbcClient db;
    private final UserRepository users;
    private final SessionService sessions;
    private final LearnerService learners;
    private final PreferencesService preferences;
    private final Map<String, Pending> pending = new ConcurrentHashMap<>();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private volatile GoogleIdTokenVerifier verifier;

    public GoogleAuthService(CodeckProperties props, Clock clock, JdbcClient db, UserRepository users, SessionService sessions,
                             LearnerService learners, PreferencesService preferences) {
        this.props = props; this.clock = clock; this.db = db; this.users = users; this.sessions = sessions;
        this.learners = learners; this.preferences = preferences;
    }

    public boolean enabled() { return props.google().enabled(); }

    public String redirectUri() { return props.publicUrl() + "/api/auth/google/callback"; }

    public String authorizationUrl() {
        if (!enabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "google_disabled", "Login Google não configurado");
        Instant now = clock.instant();
        pending.entrySet().removeIf(e -> e.getValue().createdAt().isBefore(now.minus(Duration.ofMinutes(10))));
        String state = Ids.token();
        String nonce = Ids.token();
        String verifierValue = Ids.token();
        pending.put(state, new Pending(nonce, verifierValue, now));
        Map<String, String> q = Map.of(
                "client_id", props.google().clientId(),
                "redirect_uri", redirectUri(),
                "response_type", "code",
                "scope", "openid email profile",
                "state", state,
                "nonce", nonce,
                "code_challenge", challenge(verifierValue),
                "code_challenge_method", "S256",
                "prompt", "select_account");
        return "https://accounts.google.com/o/oauth2/v2/auth?" + q.entrySet().stream()
                .map(e -> e.getKey() + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8)).collect(Collectors.joining("&"));
    }

    /** Conclui o fluxo e devolve o caminho do frontend para onde redirecionar. */
    public String callback(String code, String state, HttpServletRequest req, HttpServletResponse res) {
        Pending p = state == null ? null : pending.remove(state);
        if (p == null || p.createdAt().isBefore(clock.instant().minus(Duration.ofMinutes(10)))) return "/entrar?erro=google_state";
        try {
            String idToken = exchange(code, p.verifier());
            GoogleIdTokenVerifier.Claims claims = verifier().verify(idToken, p.nonce());
            User u = linkOrCreate(claims);
            sessions.create(u.id(), req.getHeader("User-Agent"), res);
            learners.adoptAnonymous(u, req, res);
            return u.termsAcceptedAt() == null ? "/consentimento" : "/aprender";
        } catch (ApiException e) {
            return "/entrar?erro=" + e.code();
        } catch (Exception e) {
            log.warn("Falha no login Google: {}", e.getClass().getSimpleName());
            return "/entrar?erro=google_failed";
        }
    }

    @Transactional
    public User linkOrCreate(GoogleIdTokenVerifier.Claims c) {
        Instant now = clock.instant();
        Optional<String> linked = db.sql("SELECT user_id FROM user_identities WHERE provider = 'google' AND subject = ?")
                .param(c.subject()).query(String.class).optional();
        if (linked.isPresent()) return users.findById(linked.get()).orElseThrow(() -> ApiException.notFound("Usuário"));
        if (!c.emailVerified() || c.email() == null) throw ApiException.badRequest("google_email_unverified", "O e-mail da conta Google não está verificado");
        Optional<User> byEmail = users.findByEmail(c.email());
        User u;
        if (byEmail.isPresent()) {
            u = byEmail.get();
            if (!u.emailVerified()) {
                users.setPassword(u.id(), null, now);
                users.markVerified(u.id(), now);
                sessions.revokeAll(u.id(), null);
            }
        } else {
            String learnerId = Ids.uuid();
            String name = c.name() == null || c.name().isBlank() ? c.email().substring(0, c.email().indexOf('@')) : c.name();
            if (name.length() > 80) name = name.substring(0, 80);
            u = new User(Ids.uuid(), c.email(), true, null, name, EnumSet.of(Role.STUDENT), learnerId, false, null, null, 0, null, now);
            users.insert(u, now);
            learners.createUserLearner(learnerId, u.id());
            preferences.createDefaults(u.id(), "pt-BR", null);
        }
        db.sql("INSERT INTO user_identities (provider, subject, user_id, email, created_at) VALUES ('google', ?, ?, ?, ?)")
                .params(c.subject(), u.id(), UserRepository.normalizeEmail(c.email()), Times.ts(now)).update();
        return users.findById(u.id()).orElseThrow();
    }

    private String exchange(String code, String codeVerifier) throws Exception {
        String body = Map.of("code", code, "client_id", props.google().clientId(), "client_secret", props.google().clientSecret(),
                        "redirect_uri", redirectUri(), "grant_type", "authorization_code", "code_verifier", codeVerifier)
                .entrySet().stream().map(e -> e.getKey() + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8)).collect(Collectors.joining("&"));
        HttpRequest r = HttpRequest.newBuilder(URI.create("https://oauth2.googleapis.com/token"))
                .timeout(Duration.ofSeconds(15)).header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        HttpResponse<String> resp = http.send(r, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() != 200) throw new IllegalStateException("token endpoint " + resp.statusCode());
        JsonNode n = Json.read(resp.body());
        return n.path("id_token").asText();
    }

    private GoogleIdTokenVerifier verifier() {
        if (verifier == null) verifier = GoogleIdTokenVerifier.remote(props.google().clientId(), clock);
        return verifier;
    }

    void setVerifierForTests(GoogleIdTokenVerifier v) { this.verifier = v; }

    private static String challenge(String verifier) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(d);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
