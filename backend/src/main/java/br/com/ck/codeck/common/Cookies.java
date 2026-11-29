package br.com.ck.codeck.common;

import br.com.ck.codeck.config.CodeckProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Optional;

@Component
public class Cookies {
    public static final String SESSION = "codeck_session";
    public static final String CSRF = "codeck_csrf";
    public static final String LEARNER = "codeck_learner";

    private final boolean secure;

    public Cookies(CodeckProperties props) { this.secure = props.cookies().secure(); }

    public static Optional<String> read(HttpServletRequest req, String name) {
        Cookie[] cs = req.getCookies();
        if (cs == null) return Optional.empty();
        for (Cookie c : cs) if (name.equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank()) return Optional.of(c.getValue());
        return Optional.empty();
    }

    public void set(HttpServletResponse res, String name, String value, Duration maxAge, boolean httpOnly) {
        ResponseCookie c = ResponseCookie.from(name, value).path("/").httpOnly(httpOnly).secure(secure)
                .sameSite("Lax").maxAge(maxAge).build();
        res.addHeader("Set-Cookie", c.toString());
    }

    public void clear(HttpServletResponse res, String name, boolean httpOnly) {
        set(res, name, "", Duration.ZERO, httpOnly);
    }
}
