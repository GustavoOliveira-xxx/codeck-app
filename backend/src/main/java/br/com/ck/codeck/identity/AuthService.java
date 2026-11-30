package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.RateLimiter;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.learner.LearnerService;
import br.com.ck.codeck.notify.PreferencesService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;

@Service
public class AuthService {
    public static final Duration VERIFY_TTL = Duration.ofHours(24);
    public static final Duration RESET_TTL = Duration.ofMinutes(30);
    private static final int MAX_FAILED = 8;
    private static final Set<String> WEAK = Set.of("1234567890", "12345678910", "senha12345", "password123", "qwertyuiop", "codeck1234", "abcdefghij");

    private final UserRepository users;
    private final SessionService sessions;
    private final PasswordEncoder encoder;
    private final Mailer mailer;
    private final JdbcClient db;
    private final Clock clock;
    private final RateLimiter limiter;
    private final CodeckProperties props;
    private final LearnerService learners;
    private final PreferencesService preferences;
    private final String dummyHash;

    public AuthService(UserRepository users, SessionService sessions, PasswordEncoder encoder, Mailer mailer, JdbcClient db,
                       Clock clock, RateLimiter limiter, CodeckProperties props, LearnerService learners, PreferencesService preferences) {
        this.users = users; this.sessions = sessions; this.encoder = encoder; this.mailer = mailer; this.db = db;
        this.clock = clock; this.limiter = limiter; this.props = props; this.learners = learners; this.preferences = preferences;
        this.dummyHash = encoder.encode("dummy-password-for-timing");
    }

    public record RegisterCommand(String email, String password, String displayName, String locale, String timezone,
                                  boolean acceptTerms, String ageGroup, boolean guardianConsent) {}

    @Transactional
    public void register(RegisterCommand cmd, String ip) {
        limiter.check("register:" + ip, 10, 3600);
        String email = UserRepository.normalizeEmail(cmd.email());
        if (email == null || !email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") || email.length() > 254) throw ApiException.badRequest("invalid_email", "E-mail inválido");
        validatePassword(cmd.password());
        if (!cmd.acceptTerms()) throw ApiException.badRequest("terms_required", "É preciso aceitar os termos e a política de privacidade");
        boolean minor = "minor".equals(cmd.ageGroup());
        if (!"adult".equals(cmd.ageGroup()) && !minor) throw ApiException.badRequest("age_required", "Informe a faixa etária");
        if (minor && !cmd.guardianConsent()) throw ApiException.badRequest("guardian_consent_required", "Menores de 18 anos precisam da autorização de um responsável");
        String name = cmd.displayName() == null ? "" : cmd.displayName().trim();
        if (name.isEmpty() || name.length() > 80) throw ApiException.badRequest("invalid_name", "Informe um nome de exibição (até 80 caracteres)");
        String locale = "en".equals(cmd.locale()) ? "en" : "pt-BR";

        Optional<User> existing = users.findByEmail(email);
        if (existing.isPresent()) {
            // Resposta idêntica ao cadastro novo, para não revelar se o e-mail existe.
            User u = existing.get();
            if (!props.mail().verificationRequired()) return;
            if (u.emailVerified()) {
                String[] m = MailTemplates.existing(locale, props.publicUrl() + "/entrar");
                mailer.send(email, m[0], m[1]);
            } else {
                sendVerification(u, locale);
            }
            return;
        }
        Instant now = clock.instant();
        String learnerId = Ids.uuid();
        boolean verified = !props.mail().verificationRequired();
        User u = new User(Ids.uuid(), email, verified, encoder.encode(cmd.password()), name, EnumSet.of(Role.STUDENT), learnerId,
                minor, minor ? now : null, now, 0, null, now);
        users.insert(u, now);
        learners.createUserLearner(learnerId, u.id());
        preferences.createDefaults(u.id(), locale, cmd.timezone());
        if (!verified) sendVerification(u, locale);
    }

    public void sendVerification(User u, String locale) {
        String token = issueToken(u.id(), "VERIFY", VERIFY_TTL);
        String[] m = MailTemplates.verify(locale, u.displayName(), props.publicUrl() + "/verificar-email?token=" + token);
        mailer.send(u.email(), m[0], m[1]);
    }

    @Transactional
    public User verifyEmail(String token, HttpServletRequest req, HttpServletResponse res) {
        String userId = consumeToken(token, "VERIFY");
        users.markVerified(userId, clock.instant());
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("Usuário"));
        sessions.create(u.id(), req.getHeader("User-Agent"), res);
        learners.adoptAnonymous(u, req, res);
        return u;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public User login(String emailRaw, String password, HttpServletRequest req, HttpServletResponse res, String ip) {
        String email = UserRepository.normalizeEmail(emailRaw);
        limiter.check("login-ip:" + ip, 50, 900);
        limiter.check("login:" + ip + ":" + email, 10, 900);
        Optional<User> found = email == null ? Optional.empty() : users.findByEmail(email);
        Instant now = clock.instant();
        if (found.isEmpty() || found.get().passwordHash() == null) {
            encoder.matches(password == null ? "" : password, dummyHash);
            throw invalidCredentials();
        }
        User u = found.get();
        if (u.lockedUntil() != null && u.lockedUntil().isAfter(now)) {
            encoder.matches(password == null ? "" : password, dummyHash);
            throw invalidCredentials();
        }
        if (password == null || !encoder.matches(password, u.passwordHash())) {
            int failed = u.failedLogins() + 1;
            users.recordFailedLogin(u.id(), failed >= MAX_FAILED ? 0 : failed, failed >= MAX_FAILED ? now.plus(Duration.ofMinutes(15)) : null, now);
            throw invalidCredentials();
        }
        if (!u.emailVerified() && props.mail().verificationRequired()) {
            sendVerification(u, preferences.locale(u.id()));
            throw new ApiException(HttpStatus.FORBIDDEN, "email_not_verified", "Confirme seu e-mail. Enviamos um novo link.");
        }
        users.resetFailedLogins(u.id());
        sessions.create(u.id(), req.getHeader("User-Agent"), res);
        learners.adoptAnonymous(u, req, res);
        return u;
    }

    public void forgotPassword(String emailRaw, String ip) {
        limiter.check("forgot:" + ip, 10, 3600);
        String email = UserRepository.normalizeEmail(emailRaw);
        if (email == null) return;
        limiter.check("forgot-email:" + email, 3, 3600);
        users.findByEmail(email).ifPresent(u -> {
            String token = issueToken(u.id(), "RESET", RESET_TTL);
            String[] m = MailTemplates.reset(preferences.locale(u.id()), props.publicUrl() + "/redefinir-senha?token=" + token);
            mailer.send(u.email(), m[0], m[1]);
        });
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        validatePassword(newPassword);
        String userId = consumeToken(token, "RESET");
        Instant now = clock.instant();
        users.setPassword(userId, encoder.encode(newPassword), now);
        users.markVerified(userId, now);
        sessions.revokeAll(userId, null);
    }

    public void reauthenticate(User u, String password, String sessionId) {
        limiter.check("reauth:" + u.id(), 10, 900);
        if (u.passwordHash() == null || password == null || !encoder.matches(password, u.passwordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "invalid_credentials", "Senha incorreta");
        }
        sessions.touchAuth(sessionId);
    }

    @Transactional
    public void changePassword(User u, String current, String next, String sessionId) {
        if (u.passwordHash() != null && (current == null || !encoder.matches(current, u.passwordHash()))) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "invalid_credentials", "Senha atual incorreta");
        }
        validatePassword(next);
        users.setPassword(u.id(), encoder.encode(next), clock.instant());
        sessions.revokeAll(u.id(), sessionId);
    }

    public static void validatePassword(String p) {
        if (p == null || p.length() < 10 || p.length() > 128) throw ApiException.badRequest("weak_password", "A senha precisa ter de 10 a 128 caracteres");
        if (WEAK.contains(p.toLowerCase()) || p.chars().distinct().count() < 4) throw ApiException.badRequest("weak_password", "Escolha uma senha menos previsível");
    }

    private String issueToken(String userId, String purpose, Duration ttl) {
        String token = Ids.token();
        Instant now = clock.instant();
        db.sql("INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
                .params(Ids.sha256(token), userId, purpose, Times.ts(now.plus(ttl)), Times.ts(now)).update();
        return token;
    }

    private String consumeToken(String token, String purpose) {
        if (token == null || token.isBlank()) throw invalidToken();
        Instant now = clock.instant();
        String hash = Ids.sha256(token);
        // Uso único: o UPDATE condicional garante que apenas uma requisição consome o token.
        int updated = db.sql("UPDATE auth_tokens SET used_at = ? WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?")
                .params(Times.ts(now), hash, purpose, Times.ts(now)).update();
        if (updated == 0) throw invalidToken();
        return db.sql("SELECT user_id FROM auth_tokens WHERE token_hash = ?").param(hash).query(String.class).single();
    }

    private static ApiException invalidCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "invalid_credentials", "E-mail ou senha incorretos");
    }

    private static ApiException invalidToken() {
        return ApiException.badRequest("invalid_token", "Link inválido, expirado ou já utilizado");
    }
}
