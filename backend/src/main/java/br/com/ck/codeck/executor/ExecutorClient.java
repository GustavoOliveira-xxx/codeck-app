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
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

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
    private static final Duration RUN_TIMEOUT = Duration.ofSeconds(150);
    private static final long WAKE_EVERY_MS = 4 * 60 * 1000;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).version(HttpClient.Version.HTTP_1_1).build();
    private final AtomicLong lastWake = new AtomicLong();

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
                    .timeout(RUN_TIMEOUT)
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

    public record BatchResult(ExecResult failure, List<ExecResult> runs) {}

    public BatchResult runBatch(String language, String source, List<String> stdins, String setup) {
        if (source == null || source.length() > MAX_SOURCE) return new BatchResult(new ExecResult("REJECTED", "", "Código maior que " + MAX_SOURCE + " caracteres", null, 0), List.of());
        ObjectNode body = Json.object();
        body.put("language", language);
        body.put("source", source);
        body.put("stdin", "");
        body.put("batch", String.join("\u001e", stdins));
        if (setup != null) body.put("setup", setup);
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(cfg.url() + "/run"))
                    .timeout(RUN_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + cfg.token())
                    .POST(HttpRequest.BodyPublishers.ofString(Json.write(body))).build();
            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 429) return new BatchResult(new ExecResult("REJECTED", "", "Executor ocupado; tente em instantes", null, 0), List.of());
            if (resp.statusCode() != 200) return new BatchResult(ExecResult.unavailable(), List.of());
            JsonNode n = Json.read(resp.body());
            if (!n.has("runs")) {
                List<ExecResult> runs = new ArrayList<>();
                for (String in : stdins) {
                    ExecResult r = run(language, source, in, setup);
                    if (!r.ok() && runs.isEmpty() && !"RUNTIME_ERROR".equals(r.status()) && !"TIMEOUT".equals(r.status()) && !"OUTPUT_LIMIT".equals(r.status())) return new BatchResult(r, List.of());
                    runs.add(r);
                    if (!r.ok()) break;
                }
                return new BatchResult(null, runs);
            }
            List<ExecResult> runs = new ArrayList<>();
            n.path("runs").forEach(r -> runs.add(parse(r)));
            return runs.isEmpty() ? new BatchResult(parse(n), runs) : new BatchResult(null, runs);
        } catch (Exception e) {
            log.debug("Executor indisponível: {}", e.getClass().getSimpleName());
            return new BatchResult(ExecResult.unavailable(), List.of());
        }
    }

    private static ExecResult parse(JsonNode n) {
        return new ExecResult(n.path("status").asText("UNAVAILABLE"), n.path("stdout").asText(""), n.path("stderr").asText(""),
                n.hasNonNull("exitCode") ? n.get("exitCode").asInt() : null, n.path("durationMs").asLong());
    }

    public void wake() {
        long now = System.currentTimeMillis(), last = lastWake.get();
        if (now - last < WAKE_EVERY_MS || !lastWake.compareAndSet(last, now)) return;
        HttpRequest req = HttpRequest.newBuilder(URI.create(cfg.url() + "/health")).timeout(RUN_TIMEOUT).GET().build();
        http.sendAsync(req, HttpResponse.BodyHandlers.discarding()).exceptionally(e -> null);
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
