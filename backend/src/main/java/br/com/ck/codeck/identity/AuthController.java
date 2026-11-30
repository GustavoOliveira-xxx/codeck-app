package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.ClientIp;
import br.com.ck.codeck.common.Cookies;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Autenticação", description = "Cadastro, verificação de e-mail, login, recuperação, sessões e Google OIDC")
public class AuthController {
    private final AuthService auth;
    private final GoogleAuthService google;
    private final SessionService sessions;
    private final Cookies cookies;
    private final MeView meView;
    private final String publicUrl;
    private final boolean verificationRequired;

    public AuthController(AuthService auth, GoogleAuthService google, SessionService sessions, Cookies cookies, MeView meView,
                          br.com.ck.codeck.config.CodeckProperties props) {
        this.auth = auth; this.google = google; this.sessions = sessions; this.cookies = cookies; this.meView = meView;
        this.publicUrl = props.publicUrl();
        this.verificationRequired = props.mail().verificationRequired();
    }

    public record RegisterRequest(String email, String password, String displayName, String locale, String timezone,
                                  boolean acceptTerms, String ageGroup, boolean guardianConsent) {}
    public record LoginRequest(String email, String password) {}
    public record EmailRequest(String email) {}
    public record TokenRequest(String token) {}
    public record ResetRequest(String token, String password) {}
    public record PasswordRequest(String password) {}
    public record ChangePasswordRequest(String currentPassword, String newPassword) {}

    @GetMapping("/config")
    @Operation(summary = "Métodos de entrada disponíveis")
    public Map<String, Object> config() {
        return Map.of("google", google.enabled(), "googleRedirectUri", google.redirectUri());
    }

    @PostMapping("/register")
    @Operation(summary = "Cadastro por e-mail e senha", description = "Sempre responde 202 com a mesma mensagem (evita enumeração). Envia link de verificação de uso único (24 h).")
    public ResponseEntity<Map<String, String>> register(@RequestBody RegisterRequest r, HttpServletRequest req) {
        auth.register(new AuthService.RegisterCommand(r.email(), r.password(), r.displayName(), r.locale(), r.timezone(), r.acceptTerms(), r.ageGroup(), r.guardianConsent()), ClientIp.of(req));
        // Sem verificação obrigatória a conta já pode entrar; a resposta não muda para e-mail existente ou novo.
        return ResponseEntity.accepted().body(Map.of("status", verificationRequired ? "check_email" : "can_login"));
    }

    @PostMapping("/verify-email")
    @Operation(summary = "Confirma o e-mail com o token recebido e inicia a sessão")
    public Map<String, Object> verify(@RequestBody TokenRequest r, HttpServletRequest req, HttpServletResponse res) {
        return meView.of(auth.verifyEmail(r.token(), req, res));
    }

    @PostMapping("/login")
    @Operation(summary = "Entrar com e-mail e senha", description = "401 invalid_credentials (genérico); 403 email_not_verified; 429 rate_limited. Adota o progresso anônimo deste navegador.")
    public Map<String, Object> login(@RequestBody LoginRequest r, HttpServletRequest req, HttpServletResponse res) {
        return meView.of(auth.login(r.email(), r.password(), req, res, ClientIp.of(req)));
    }

    @PostMapping("/logout")
    @Operation(summary = "Sair: revoga a sessão atual")
    public ResponseEntity<Void> logout(HttpServletResponse res) {
        CurrentUser.session().ifPresent(s -> sessions.revoke(s.id()));
        cookies.clear(res, Cookies.SESSION, true);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Solicita link de redefinição (30 min, uso único). Sempre 202.")
    public ResponseEntity<Map<String, String>> forgot(@RequestBody EmailRequest r, HttpServletRequest req) {
        auth.forgotPassword(r.email(), ClientIp.of(req));
        // Sem verificação obrigatória a conta já pode entrar; a resposta não muda para e-mail existente ou novo.
        return ResponseEntity.accepted().body(Map.of("status", "check_email"));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Redefine a senha e revoga todas as sessões")
    public Map<String, String> reset(@RequestBody ResetRequest r) {
        auth.resetPassword(r.token(), r.password());
        return Map.of("status", "password_reset");
    }

    @PostMapping("/reauth")
    @RequireRole
    @Operation(summary = "Autenticação recente (exigida para exportar ou excluir dados)")
    public Map<String, String> reauth(@RequestBody PasswordRequest r) {
        User u = CurrentUser.require();
        auth.reauthenticate(u, r.password(), CurrentUser.session().orElseThrow().id());
        return Map.of("status", "ok");
    }

    @PostMapping("/change-password")
    @RequireRole
    @Operation(summary = "Troca a senha e encerra as outras sessões")
    public Map<String, String> changePassword(@RequestBody ChangePasswordRequest r) {
        auth.changePassword(CurrentUser.require(), r.currentPassword(), r.newPassword(), CurrentUser.session().orElseThrow().id());
        return Map.of("status", "ok");
    }

    @GetMapping("/sessions")
    @RequireRole
    @Operation(summary = "Sessões ativas da conta")
    public List<Map<String, Object>> listSessions() {
        User u = CurrentUser.require();
        String current = CurrentUser.session().map(CurrentUser.SessionInfo::id).orElse("");
        return sessions.listForUser(u.id()).stream().map(s -> sessions.describe(s, current)).toList();
    }

    @DeleteMapping("/sessions/{id}")
    @RequireRole
    @Operation(summary = "Revoga uma sessão da própria conta")
    public ResponseEntity<Void> revoke(@PathVariable String id) {
        if (!sessions.revokeOwned(CurrentUser.require().id(), id)) return ResponseEntity.notFound().build();
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sessions/revoke-others")
    @RequireRole
    @Operation(summary = "Encerra todas as outras sessões")
    public ResponseEntity<Void> revokeOthers() {
        sessions.revokeAll(CurrentUser.require().id(), CurrentUser.session().orElseThrow().id());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/google/start")
    @Operation(summary = "Inicia login Google (redireciona ao Google com state, nonce e PKCE)")
    public void googleStart(HttpServletResponse res) throws IOException {
        res.sendRedirect(google.authorizationUrl());
    }

    @GetMapping("/google/callback")
    @Operation(summary = "Callback OIDC do Google: valida o ID token no servidor e vincula a conta")
    public void googleCallback(@RequestParam(required = false) String code, @RequestParam(required = false) String state,
                               @RequestParam(required = false) String error, HttpServletRequest req, HttpServletResponse res) throws IOException {
        if (error != null || code == null) { res.sendRedirect(publicUrl + "/entrar?erro=google_cancelled"); return; }
        res.setStatus(HttpStatus.FOUND.value());
        res.sendRedirect(publicUrl + google.callback(code, state, req, res));
    }

    @GetMapping("/me")
    @Operation(summary = "Usuário atual (200 com authenticated=false quando sem sessão)")
    public Map<String, Object> me() {
        return CurrentUser.get().map(meView::of).orElseGet(() -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("authenticated", false);
            return m;
        });
    }
}
