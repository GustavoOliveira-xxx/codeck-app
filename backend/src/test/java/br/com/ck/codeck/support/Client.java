package br.com.ck.codeck.support;

import br.com.ck.codeck.common.Json;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/** Cliente de teste que guarda cookies (sessão, CSRF, learner) entre requisições, como um navegador. */
public class Client {
    private final MockMvc mvc;
    private final Map<String, String> cookies = new LinkedHashMap<>();
    public record Res(int status, JsonNode json, String raw) {}

    public Client(MockMvc mvc) { this.mvc = mvc; }

    public Res get(String path) { return send(MockMvcRequestBuilders.get(path).accept(MediaType.APPLICATION_JSON), false); }
    public Res post(String path, Object body) { return send(withBody(MockMvcRequestBuilders.post(path), body), true); }
    public Res put(String path, Object body) { return send(withBody(MockMvcRequestBuilders.put(path), body), true); }
    public Res delete(String path) { return send(MockMvcRequestBuilders.delete(path), true); }
    public Res postNoCsrf(String path, Object body) { return send(withBody(MockMvcRequestBuilders.post(path), body), false); }

    private MockHttpServletRequestBuilder withBody(MockHttpServletRequestBuilder b, Object body) {
        if (body == null) return b;
        return b.contentType(MediaType.APPLICATION_JSON).content(body instanceof String s ? s : Json.write(body));
    }

    public Res send(MockHttpServletRequestBuilder b, boolean csrf) {
        try {
            if (csrf && !cookies.containsKey("codeck_csrf")) get("/api/auth/me");
            if (!cookies.isEmpty()) b.cookie(cookies.entrySet().stream().map(e -> new Cookie(e.getKey(), e.getValue())).toArray(Cookie[]::new));
            if (csrf) b.header("X-CSRF-Token", cookies.get("codeck_csrf"));
            MockHttpServletResponse r = mvc.perform(b).andReturn().getResponse();
            for (String h : r.getHeaders("Set-Cookie")) {
                String[] kv = h.split(";", 2)[0].split("=", 2);
                if (h.toLowerCase().contains("max-age=0")) cookies.remove(kv[0]); else cookies.put(kv[0], kv.length > 1 ? kv[1] : "");
            }
            String raw = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            JsonNode json = raw.isBlank() || !(raw.startsWith("{") || raw.startsWith("[")) ? null : Json.read(raw);
            return new Res(r.getStatus(), json, raw);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    public String cookie(String name) { return cookies.get(name); }
    public void setCookie(String name, String value) { cookies.put(name, value); }
}
