package br.com.ck.codeck.executor;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.config.CodeckProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Cliente do executor isolado (processo separado, ver executor/). A API nunca executa código de estudante.
 * Estados: OK, COMPILE_ERROR, RUNTIME_ERROR, TIMEOUT, OUTPUT_LIMIT, REJECTED (restrição), UNAVAILABLE.
 */
@Component
public class ExecutorClient {
    private static final Logger log = LoggerFactory.getLogger(ExecutorClient.class);
    public static final int MAX_SOURCE = 20_000;
    public static final int MAX_STDIN = 10_000;

    public record ExecResult(String status, String stdout, String stderr, Integer exitCode, long durationMs) {
        public static ExecResult unavailable() { return new ExecResult("UNAVAILABLE", "", "", null, 0); }
        public boolean ok() { return "OK".equals(status); }
    }

    private final CodeckProperties.Executor cfg;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).version(HttpClient.Version.HTTP_1_1).build();

    public ExecutorClient(CodeckProperties props) { this.cfg = props.executor(); }

    public ExecResult run(String language, String source, String stdin, String setup) {
        if (source == null || source.length() > MAX_SOURCE) return new ExecResult("REJECTED", "", "Código maior que " + MAX_SOURCE + " caracteres", null, 0);
        if (stdin != null && stdin.length() > MAX_STDIN) return new ExecResult("REJECTED", "", "Entrada maior que " + MAX_STDIN + " caracteres", null, 0);
        ObjectNode body = Json.object();
        body.put("language", language);
        body.put("source", source);
        body.put("stdin", stdin == null ? "" : stdin);
        if (setup != null) body.put("setup", setup);
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(cfg.url() + "/run"))
                    .timeout(Duration.ofSeconds(40))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + cfg.token())
                    .POST(HttpRequest.BodyPublishers.ofString(Json.write(body))).build();
            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 429) return new ExecResult("REJECTED", "", "Executor ocupado; tente em instantes", null, 0);
            if (resp.statusCode() != 200) return ExecResult.unavailable();
            JsonNode n = Json.read(resp.body());
            return new ExecResult(n.path("status").asText("UNAVAILABLE"), n.path("stdout").asText(""), n.path("stderr").asText(""),
                    n.hasNonNull("exitCode") ? n.get("exitCode").asInt() : null, n.path("durationMs").asLong());
        } catch (Exception e) {
            log.debug("Executor indisponível: {}", e.getClass().getSimpleName());
            return ExecResult.unavailable();
        }
    }

    public boolean healthy() {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(cfg.url() + "/health")).timeout(Duration.ofSeconds(2)).GET().build();
            HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() != 200) return false;
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public JsonNode capabilities() {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(cfg.url() + "/health")).timeout(Duration.ofSeconds(2)).GET().build();
            HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
            return r.statusCode() == 200 ? Json.read(r.body()) : Json.object().put("status", "UNAVAILABLE");
        } catch (Exception e) {
            return Json.object().put("status", "UNAVAILABLE");
        }
    }
}
