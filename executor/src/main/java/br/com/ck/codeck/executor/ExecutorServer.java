package br.com.ck.codeck.executor;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Executor isolado do CodeCK. Processo separado da API, sem acesso ao banco nem a credenciais da aplicação.
 * Cada execução roda num contêiner Docker descartável: rede desativada, raiz somente leitura, usuário sem privilégios,
 * sem capabilities, limites de memória, CPU, processos, tempo, tamanho de saída e de entrada.
 *
 * <p>POST /run  {"language","source","stdin","setup"} com Authorization: Bearer &lt;CODECK_EXECUTOR_TOKEN&gt;<br>
 * GET /health   linguagens disponíveis e limites.</p>
 *
 * <p>Status: OK, COMPILE_ERROR, RUNTIME_ERROR, TIMEOUT, OUTPUT_LIMIT, REJECTED, UNAVAILABLE.</p>
 */
public final class ExecutorServer {
    static final int MAX_SOURCE = 20_000, MAX_STDIN = 10_000, MAX_OUTPUT = 64 * 1024;
    static final int COMPILE_ERROR_EXIT = 101;

    record Lang(String image, String file, String script, int runSeconds, int wallSeconds) {}

    static final Map<String, Lang> LANGS = new LinkedHashMap<>();
    static {
        // runSeconds limita a execução do programa (timeout dentro do contêiner); wallSeconds limita tudo (compilação incluída).
        LANGS.put("java", new Lang("eclipse-temurin:21-jdk-alpine", "Main.java",
                "javac -J-Xshare:auto -encoding UTF-8 -d /tmp/out /work/Main.java || exit 101; timeout -s KILL %d java -Xmx128m -Xss8m -XX:TieredStopAtLevel=1 -cp /tmp/out Main", 5, 30));
        LANGS.put("c", new Lang("gcc:14", "main.c", "gcc -std=c17 -O1 -Wall -o /tmp/a /work/main.c -lm || exit 101; timeout -s KILL %d /tmp/a", 3, 20));
        LANGS.put("cpp", new Lang("gcc:14", "main.cpp", "g++ -std=c++20 -O1 -Wall -o /tmp/a /work/main.cpp || exit 101; timeout -s KILL %d /tmp/a", 3, 30));
        LANGS.put("csharp", new Lang("codeck-exec-csharp:1", "Program.cs",
                "cs-compile /work/Program.cs >/tmp/cc.log 2>&1 || { cat /tmp/cc.log >&2; exit 101; }; cp /opt/cs/app.runtimeconfig.json /tmp/; timeout -s KILL %d dotnet /tmp/app.dll", 5, 40));
        LANGS.put("python", new Lang("python:3.12-alpine", "main.py", "timeout -s KILL %d python3 -I -B /work/main.py", 5, 15));
        LANGS.put("javascript", new Lang("node:22-alpine", "main.js", "timeout -s KILL %d node --max-old-space-size=96 /work/main.js", 5, 15));
        LANGS.put("typescript", new Lang("node:22-alpine", "main.ts", "cp /work/main.ts /tmp/main.ts && timeout -s KILL %d node --experimental-strip-types --no-warnings --max-old-space-size=96 /tmp/main.ts", 5, 15));
        LANGS.put("sql", new Lang("python:3.12-alpine", "query.sql", "timeout -s KILL %d python3 -I -B /work/runner.py", 5, 15));
    }

    static final String SQL_RUNNER = """
            import sqlite3, sys
            con = sqlite3.connect(':memory:')
            try:
                con.executescript(open('/work/setup.sql', encoding='utf-8').read())
            except Exception as e:
                print('Erro no setup: %s' % e, file=sys.stderr); sys.exit(2)
            sql = open('/work/query.sql', encoding='utf-8').read()
            try:
                stmts, buf = [], ''
                for ch in sql:
                    buf += ch
                    if ch == ';' and sqlite3.complete_statement(buf):
                        stmts.append(buf); buf = ''
                if buf.strip(): stmts.append(buf)
                cur = None
                for s in stmts:
                    if s.strip().strip(';').strip():
                        cur = con.execute(s)
                if cur is not None and cur.description is not None:
                    for row in cur.fetchall():
                        print('|'.join('' if c is None else str(c) for c in row))
            except Exception as e:
                print('Erro SQL: %s' % e, file=sys.stderr); sys.exit(101)
            """;

    private final String token;
    private final String docker;
    private final Semaphore slots;
    private final AtomicInteger waiting = new AtomicInteger();
    private final int maxQueue;

    ExecutorServer(String token, String docker, int concurrency, int maxQueue) {
        this.token = token; this.docker = docker; this.slots = new Semaphore(concurrency, true); this.maxQueue = maxQueue;
    }

    public static void main(String[] args) throws IOException {
        String token = env("CODECK_EXECUTOR_TOKEN", "dev-executor-token");
        int port = Integer.parseInt(env("CODECK_EXECUTOR_PORT", "8090"));
        String bind = env("CODECK_EXECUTOR_BIND", "127.0.0.1");
        ExecutorServer s = new ExecutorServer(token, env("CODECK_DOCKER_BIN", "docker"), Integer.parseInt(env("CODECK_EXECUTOR_CONCURRENCY", "2")), 8);
        HttpServer http = HttpServer.create(new InetSocketAddress(bind, port), 32);
        http.setExecutor(Executors.newFixedThreadPool(12));
        http.createContext("/health", s::health);
        http.createContext("/run", s::run);
        http.start();
        System.out.println("CodeCK Executor ouvindo em " + bind + ":" + port);
    }

    static String env(String k, String d) { String v = System.getenv(k); return v == null || v.isBlank() ? d : v; }

    void health(HttpExchange ex) throws IOException {
        Map<String, Object> langs = new LinkedHashMap<>();
        boolean dockerOk = false;
        try {
            Process p = new ProcessBuilder(docker, "image", "ls", "--format", "{{.Repository}}:{{.Tag}}").redirectErrorStream(true).start();
            String out = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            dockerOk = p.waitFor(10, TimeUnit.SECONDS) && p.exitValue() == 0;
            for (var e : LANGS.entrySet()) langs.put(e.getKey(), dockerOk && out.contains(e.getValue().image()));
        } catch (Exception e) {
            LANGS.keySet().forEach(k -> langs.put(k, false));
        }
        StringBuilder sb = new StringBuilder("{\"status\":\"").append(dockerOk ? "UP" : "DEGRADED").append("\",\"isolation\":\"docker\",\"languages\":{");
        int i = 0;
        for (var e : langs.entrySet()) sb.append(i++ > 0 ? "," : "").append('"').append(e.getKey()).append("\":").append(e.getValue());
        sb.append("},\"limits\":{\"memoryMb\":256,\"cpus\":1,\"pids\":64,\"network\":\"none\",\"maxSourceChars\":").append(MAX_SOURCE)
                .append(",\"maxStdinChars\":").append(MAX_STDIN).append(",\"maxOutputBytes\":").append(MAX_OUTPUT).append(",\"runSeconds\":{");
        i = 0;
        for (var e : LANGS.entrySet()) sb.append(i++ > 0 ? "," : "").append('"').append(e.getKey()).append("\":").append(e.getValue().runSeconds());
        sb.append("}}}");
        send(ex, 200, sb.toString());
    }

    void run(HttpExchange ex) throws IOException {
        if (!"POST".equals(ex.getRequestMethod())) { send(ex, 405, "{\"error\":\"method\"}"); return; }
        String auth = ex.getRequestHeaders().getFirst("Authorization");
        if (auth == null || !MessageDigest.isEqual(("Bearer " + token).getBytes(StandardCharsets.UTF_8), auth.getBytes(StandardCharsets.UTF_8))) {
            send(ex, 401, "{\"error\":\"unauthorized\"}");
            return;
        }
        byte[] body = readLimited(ex.getRequestBody(), 64 * 1024);
        if (body == null) { send(ex, 413, result("REJECTED", "", "Requisição grande demais", null, 0)); return; }
        Map<String, String> req = MiniJson.parseFlat(new String(body, StandardCharsets.UTF_8));
        String language = req.getOrDefault("language", "");
        String source = req.getOrDefault("source", "");
        String stdin = req.getOrDefault("stdin", "");
        Lang lang = LANGS.get(language);
        if (lang == null) { send(ex, 200, result("REJECTED", "", "Linguagem não suportada", null, 0)); return; }
        if (source.length() > MAX_SOURCE || stdin.length() > MAX_STDIN) { send(ex, 200, result("REJECTED", "", "Código ou entrada acima do limite", null, 0)); return; }
        if (waiting.incrementAndGet() > maxQueue) { waiting.decrementAndGet(); send(ex, 429, "{\"error\":\"busy\"}"); return; }
        try {
            if (!slots.tryAcquire(30, TimeUnit.SECONDS)) { send(ex, 429, "{\"error\":\"busy\"}"); return; }
            try {
                send(ex, 200, execute(lang, source, stdin, req.get("setup")));
            } finally {
                slots.release();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            send(ex, 503, result("UNAVAILABLE", "", "", null, 0));
        } finally {
            waiting.decrementAndGet();
        }
    }

    String execute(Lang lang, String source, String stdin, String setup) {
        Path dir = null;
        String name = "codeck-run-" + UUID.randomUUID();
        long start = System.nanoTime();
        try {
            dir = Files.createTempDirectory("codeck-exec-", PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwxr-xr-x")));
            Files.writeString(dir.resolve(lang.file()), source, StandardCharsets.UTF_8);
            if ("query.sql".equals(lang.file())) {
                Files.writeString(dir.resolve("setup.sql"), setup == null ? "" : setup, StandardCharsets.UTF_8);
                Files.writeString(dir.resolve("runner.py"), SQL_RUNNER, StandardCharsets.UTF_8);
            }
            try (var files = Files.list(dir)) { for (Path f : files.toList()) f.toFile().setReadable(true, false); }
            List<String> cmd = new ArrayList<>(List.of(docker, "run", "--rm", "-i", "--name", name,
                    "--network", "none", "--read-only", "--tmpfs", "/tmp:rw,exec,nosuid,size=128m",
                    "--memory", "256m", "--memory-swap", "256m", "--cpus", "1", "--pids-limit", "64",
                    "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--user", "65534:65534",
                    "-e", "HOME=/tmp", "-e", "DOTNET_CLI_TELEMETRY_OPTOUT=1",
                    "-v", dir.toAbsolutePath() + ":/work:ro", "-w", "/tmp", lang.image(), "sh", "-c", lang.script().formatted(lang.runSeconds())));
            Process p = new ProcessBuilder(cmd).start();
            try (OutputStream in = p.getOutputStream()) { in.write(stdin.getBytes(StandardCharsets.UTF_8)); } catch (IOException ignored) { }
            Capture out = new Capture(p.getInputStream(), MAX_OUTPUT), err = new Capture(p.getErrorStream(), MAX_OUTPUT);
            out.start(); err.start();
            boolean finished = p.waitFor(lang.wallSeconds(), TimeUnit.SECONDS);
            if (!finished || out.overflow || err.overflow) {
                new ProcessBuilder(docker, "kill", name).start().waitFor(10, TimeUnit.SECONDS);
                p.destroyForcibly();
            }
            out.join(2000); err.join(2000);
            long ms = (System.nanoTime() - start) / 1_000_000;
            if (out.overflow || err.overflow) return result("OUTPUT_LIMIT", out.text(), "Saída acima de " + MAX_OUTPUT / 1024 + " KB", null, ms);
            if (!finished) return result("TIMEOUT", out.text(), "Tempo limite excedido", null, ms);
            int code = p.exitValue();
            String stderr = err.text();
            if (code == 125 || stderr.contains("Unable to find image") || stderr.startsWith("docker:")) return result("UNAVAILABLE", "", "", null, ms);
            if (code == COMPILE_ERROR_EXIT) return result("COMPILE_ERROR", out.text(), stderr, code, ms);
            if (code == 137 || code == 124) return result("TIMEOUT", out.text(), "Tempo limite de " + lang.runSeconds() + " s excedido (ou memória esgotada)", code, ms);
            if (code != 0) return result("RUNTIME_ERROR", out.text(), stderr, code, ms);
            return result("OK", out.text(), stderr, 0, ms);
        } catch (IOException e) {
            return result("UNAVAILABLE", "", "", null, 0);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return result("UNAVAILABLE", "", "", null, 0);
        } finally {
            if (dir != null) deleteQuietly(dir);
        }
    }

    static final class Capture extends Thread {
        private final InputStream in;
        private final int max;
        private final ByteArrayOutputStream buf = new ByteArrayOutputStream();
        volatile boolean overflow;

        Capture(InputStream in, int max) { this.in = in; this.max = max; setDaemon(true); }

        @Override public void run() {
            byte[] b = new byte[8192];
            try {
                int n;
                while ((n = in.read(b)) > 0) {
                    if (buf.size() + n > max) { buf.write(b, 0, Math.max(0, max - buf.size())); overflow = true; break; }
                    buf.write(b, 0, n);
                }
            } catch (IOException ignored) { }
        }

        String text() { return buf.toString(StandardCharsets.UTF_8); }
    }

    static String result(String status, String stdout, String stderr, Integer exit, long ms) {
        return "{\"status\":\"" + status + "\",\"stdout\":" + MiniJson.quote(stdout) + ",\"stderr\":" + MiniJson.quote(stderr)
                + ",\"exitCode\":" + (exit == null ? "null" : exit) + ",\"durationMs\":" + ms + "}";
    }

    static byte[] readLimited(InputStream in, int max) throws IOException {
        byte[] data = in.readNBytes(max + 1);
        return data.length > max ? null : data;
    }

    static void send(HttpExchange ex, int code, String json) throws IOException {
        byte[] b = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.sendResponseHeaders(code, b.length);
        try (OutputStream o = ex.getResponseBody()) { o.write(b); }
    }

    static void deleteQuietly(Path dir) {
        try (var walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> { try { Files.deleteIfExists(p); } catch (IOException ignored) { } });
        } catch (IOException ignored) { }
    }
}
