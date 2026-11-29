package br.com.ck.codeck.identity;

import br.com.ck.codeck.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Instant;
import java.util.Optional;

/** Acesso ao usuário autenticado da requisição atual (definido pelo {@link AuthFilter}). */
public final class CurrentUser {
    static final String USER_ATTR = "codeck.user";
    static final String SESSION_ATTR = "codeck.session";

    private CurrentUser() {}

    public record SessionInfo(String id, Instant authAt) {}

    public static Optional<User> get() {
        HttpServletRequest req = request();
        return req == null ? Optional.empty() : Optional.ofNullable((User) req.getAttribute(USER_ATTR));
    }

    public static User require() {
        return get().orElseThrow(ApiException::unauthorized);
    }

    public static Optional<SessionInfo> session() {
        HttpServletRequest req = request();
        return req == null ? Optional.empty() : Optional.ofNullable((SessionInfo) req.getAttribute(SESSION_ATTR));
    }

    private static HttpServletRequest request() {
        var attrs = RequestContextHolder.getRequestAttributes();
        return attrs instanceof ServletRequestAttributes s ? s.getRequest() : null;
    }
}
