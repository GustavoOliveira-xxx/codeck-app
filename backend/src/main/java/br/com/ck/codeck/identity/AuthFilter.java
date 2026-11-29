package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.Cookies;
import br.com.ck.codeck.common.ErrorBody;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Set;

/**
 * Resolve a sessão a partir do cookie e aplica proteção CSRF por double-submit cookie:
 * métodos que alteram estado exigem o cabeçalho X-CSRF-Token igual ao cookie codeck_csrf.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class AuthFilter extends OncePerRequestFilter {
    private static final Set<String> SAFE = Set.of("GET", "HEAD", "OPTIONS", "TRACE");
    private static final List<String> CSRF_EXEMPT = List.of("/api/demo/webhooks/stripe");

    private final SessionService sessions;
    private final UserRepository users;
    private final Cookies cookies;

    public AuthFilter(SessionService sessions, UserRepository users, Cookies cookies) {
        this.sessions = sessions; this.users = users; this.cookies = cookies;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String path = req.getRequestURI();
        boolean api = path.startsWith("/api/");
        if (api) {
            String csrf = Cookies.read(req, Cookies.CSRF).orElse(null);
            if (csrf == null) {
                csrf = Ids.shortToken(24);
                cookies.set(res, Cookies.CSRF, csrf, Duration.ofDays(365), false);
            }
            if (!SAFE.contains(req.getMethod()) && CSRF_EXEMPT.stream().noneMatch(path::startsWith)) {
                String header = req.getHeader("X-CSRF-Token");
                String cookie = Cookies.read(req, Cookies.CSRF).orElse(null);
                if (cookie == null || header == null || !MessageDigest.isEqual(cookie.getBytes(StandardCharsets.UTF_8), header.getBytes(StandardCharsets.UTF_8))) {
                    res.setStatus(403);
                    res.setContentType("application/json;charset=UTF-8");
                    res.getWriter().write(Json.write(new ErrorBody("csrf", "Token CSRF ausente ou inválido. Recarregue a página.", List.of())));
                    return;
                }
            }
            Cookies.read(req, Cookies.SESSION).flatMap(sessions::resolve).ifPresent(s ->
                    users.findById(s.userId()).ifPresent(u -> {
                        req.setAttribute(CurrentUser.USER_ATTR, u);
                        req.setAttribute(CurrentUser.SESSION_ATTR, new CurrentUser.SessionInfo(s.id(), s.authAt()));
                    }));
        }
        chain.doFilter(req, res);
    }
}
