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

public final class ExecutorServer {
    static final int MAX_SOURCE = 20_000, MAX_STDIN = 10_000, MAX_OUTPUT = 64 * 1024;
    static final int COMPILE_ERROR_EXIT = 101;

    record Lang(String image, String file, String compile, String run, int runSeconds, int wallSeconds) {
        String script() { return compile.isEmpty() ? run : compile + "; " + run; }
    }

    static final Map<String, Lang> LANGS = new LinkedHashMap<>();
    static {
        LANGS.put("java", new Lang("eclipse-temurin:21-jdk-alpine", "Main.java",
                "javac -J-Xshare:auto -J-XX:ActiveProcessorCount=1 -J-XX:+UseSerialGC -encoding UTF-8 -d /tmp/out /work/Main.java || exit 101",
                "timeout -s KILL %d java -Xmx128m -Xss8m -XX:TieredStopAtLevel=1 -XX:ActiveProcessorCount=1 -XX:+UseSerialGC -Xshare:auto -cp /tmp/out Main", 5, 30));
        LANGS.put("c", new Lang("gcc:14", "main.c", "gcc -std=c17 -O1 -Wall -o /tmp/a /work/main.c -lm || exit 101", "timeout -s KILL %d /tmp/a", 3, 20));
        LANGS.put("cpp", new Lang("gcc:14", "main.cpp", "g++ -std=c++20 -O1 -Wall -o /tmp/a /work/main.cpp || exit 101", "timeout -s KILL %d /tmp/a", 3, 30));
        LANGS.put("csharp", new Lang("codeck-exec-csharp:1", "Program.cs",
                "cs-compile /work/Program.cs >/tmp/cc.log 2>&1 || { cat /tmp/cc.log >&2; exit 101; }; cp /opt/cs/app.runtimeconfig.json /tmp/",
                "timeout -s KILL %d dotnet /tmp/app.dll", 5, 40));
        LANGS.put("python", new Lang("python:3.12-alpine", "main.py", "", "timeout -s KILL %d python3 -I -B /work/main.py", 5, 15));
        LANGS.put("javascript", new Lang("node:22-alpine", "main.js", "", "timeout -s KILL %d node --max-old-space-size=96 /work/main.js", 5, 15));
        LANGS.put("typescript", new Lang("node:22-alpine", "main.ts", "cp /work/main.ts /tmp/main.ts || exit 1",
                "timeout -s KILL %d node --experimental-strip-types --no-warnings --max-old-space-size=96 /tmp/main.ts", 5, 15));
        LANGS.put("sql", new Lang("python:3.12-alpine", "query.sql", "", "timeout -s KILL %d python3 -I -B /work/runner.py /work", 5, 15));
    }

    static final String SQL_RUNNER = """
            import os, sqlite3, sys
            work = sys.argv[1] if len(sys.argv) > 1 else '/work'
            con = sqlite3.connect(':memory:')
            try:
                con.executescript(open(os.path.join(work, 'setup.sql'), encoding='utf-8').read())
            except Exception as e:
                print('Erro no setup: %s' % e, file=sys.stderr); sys.exit(2)
            sql = open(os.path.join(work, 'query.sql'), encoding='utf-8').read()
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

    static final Map<String, String> TOOLS = Map.of("java", "javac", "c", "gcc", "cpp", "g++", "csharp", "cs-compile",
            "python", "python3", "javascript", "node", "typescript", "node", "sql", "python3");
    static final long NATIVE_MEMORY = 256L * 1024 * 1024;
    static final int SANDBOX_UID = 65534;
    static final String BATCH_SEPARATOR = "\u001e";
    static final int MAX_BATCH = 12;

    private final String token;
    private final String docker;
    private final boolean process;
    private final boolean boxed;
    private final boolean root;
    private final Semaphore slots;
    private final AtomicInteger waiting = new AtomicInteger();
    private final int maxQueue;

    ExecutorServer(String token, String docker, int concurrency, int maxQueue) {
        this(token, docker, concurrency, maxQueue, false);
    }

    ExecutorServer(String token, String docker, int concurrency, int maxQueue, boolean process) {
        this.token = token; this.docker = docker; this.slots = new Semaphore(concurrency, true); this.maxQueue = maxQueue;
        this.process = process;
        this.root = process && isRoot();
        this.boxed = process && probeBox(root);
    }

    public static void main(String[] args) throws IOException {
        String token = env("CODECK_EXECUTOR_TOKEN", "dev-executor-token");
        int port = Integer.parseInt(env("CODECK_EXECUTOR_PORT", env("PORT", "8090")));
        String bind = env("CODECK_EXECUTOR_BIND", "127.0.0.1");
        boolean process = "process".equalsIgnoreCase(env("CODECK_EXECUTOR_ISOLATION", "docker"));
        ExecutorServer s = new ExecutorServer(token, env("CODECK_DOCKER_BIN", "docker"), Integer.parseInt(env("CODECK_EXECUTOR_CONCURRENCY", "2")), 8, process);
        HttpServer http = HttpServer.create(new InetSocketAddress(bind, port), 32);
        http.setExecutor(Executors.newFixedThreadPool(12));
        http.createContext("/health", s::health);
        http.createContext("/run", s::run);
        http.start();
        System.out.println("CodeCK Executor ouvindo em " + bind + ":" + port + " (isolamento: " + s.isolation() + ")");
    }

    static String env(String k, String d) { String v = System.getenv(k); return v == null || v.isBlank() ? d : v; }

    String isolation() { return !process ? "docker" : boxed ? "sandbox" : "process"; }

    boolean privileged() { return root; }

    static boolean isRoot() {
        try {
            Process p = new ProcessBuilder("id", "-u").redirectErrorStream(true).start();
            String out = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8).trim();
            return p.waitFor(5, TimeUnit.SECONDS) && "0".equals(out);
        } catch (Exception e) {
            return false;
        }
    }

    static boolean probeBox(boolean root) {
        if ("off".equalsIgnoreCase(env("CODECK_EXECUTOR_SANDBOX", "auto"))) return false;
        try {
            List<String> cmd = new ArrayList<>();
            if (root) cmd.addAll(dropPrivileges());
            cmd.addAll(boxBase());
            cmd.add("true");
            Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
            p.getInputStream().readAllBytes();
            return p.waitFor(10, TimeUnit.SECONDS) && p.exitValue() == 0;
        } catch (Exception e) {
            return false;
        }
    }

    static List<String> boxBase() {
        List<String> cmd = new ArrayList<>(List.of("bwrap", "--unshare-all", "--die-with-parent", "--proc", "/proc", "--dev", "/dev"));
        for (String d : List.of("/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/libx32", "/etc", "/opt")) cmd.addAll(List.of("--ro-bind-try", d, d));
        return cmd;
    }

    static List<String> dropPrivileges() {
        return List.of("setpriv", "--reuid=" + SANDBOX_UID, "--regid=" + SANDBOX_UID, "--clear-groups", "--inh-caps=-all", "--no-new-privs");
    }

    static boolean onPath(String tool) {
        for (String d : System.getenv().getOrDefault("PATH", "/usr/local/bin:/usr/bin:/bin").split(":")) {
            if (Files.isExecutable(Path.of(d, tool))) return true;
        }
        return false;
    }

    void health(HttpExchange ex) throws IOException {
        Map<String, Object> langs = new LinkedHashMap<>();
        boolean ready;
        if (process) {
            for (var e : LANGS.keySet()) langs.put(e, onPath(TOOLS.get(e)));
            ready = langs.values().stream().anyMatch(Boolean.TRUE::equals);
        } else {
            ready = false;
            try {
                Process p = new ProcessBuilder(docker, "image", "ls", "--format", "{{.Repository}}:{{.Tag}}").redirectErrorStream(true).start();
                String out = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
                ready = p.waitFor(10, TimeUnit.SECONDS) && p.exitValue() == 0;
                for (var e : LANGS.entrySet()) langs.put(e.getKey(), ready && out.contains(e.getValue().image()));
            } catch (Exception e) {
                LANGS.keySet().forEach(k -> langs.put(k, false));
            }
        }
        StringBuilder sb = new StringBuilder("{\"status\":\"").append(ready ? "UP" : "DEGRADED").append("\",\"isolation\":\"").append(isolation()).append("\",\"languages\":{");
        int i = 0;
        for (var e : langs.entrySet()) sb.append(i++ > 0 ? "," : "").append('"').append(e.getKey()).append("\":").append(e.getValue());
        sb.append("},\"limits\":{\"memoryMb\":256,\"cpus\":1,\"pids\":64,\"network\":\"").append(!process || boxed ? "none" : "open")
                .append("\",\"maxSourceChars\":").append(MAX_SOURCE)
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
            if (!slots.tryAcquire(60, TimeUnit.SECONDS)) { send(ex, 429, "{\"error\":\"busy\"}"); return; }
            try {
                String batch = req.get("batch");
                send(ex, 200, batch == null ? execute(lang, source, stdin, req.get("setup")) : executeBatch(lang, source, List.of(batch.split(BATCH_SEPARATOR, -1)), req.get("setup")));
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

    List<String> dockerCommand(Lang lang, Path dir, String name) {
        return new ArrayList<>(List.of(docker, "run", "--rm", "-i", "--name", name,
                "--network", "none", "--read-only", "--tmpfs", "/tmp:rw,exec,nosuid,size=128m",
                "--memory", "256m", "--memory-swap", "256m", "--cpus", "1", "--pids-limit", "64",
                "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--user", "65534:65534",
                "-e", "HOME=/tmp", "-e", "DOTNET_CLI_TELEMETRY_OPTOUT=1",
                "-v", dir.toAbsolutePath() + ":/work:ro", "-w", "/tmp", lang.image(), "sh", "-c", lang.script().formatted(lang.runSeconds())));
    }

    static String processScript(Lang lang, String script, boolean boxed, Path dir, Path tmp) {
        script = script.replace("timeout -s KILL", "timeout --foreground -s KILL");
        if (lang.file().endsWith(".c") || lang.file().endsWith(".cpp") || lang.file().endsWith(".py") || lang.file().endsWith(".sql")) {
            script = script.replace("timeout --foreground -s KILL", "prlimit --as=" + NATIVE_MEMORY + " timeout --foreground -s KILL");
        }
        if (!boxed) {
            Map<String, String> to = Map.of("/work", dir.toAbsolutePath().toString(), "/tmp", tmp.toAbsolutePath().toString());
            script = java.util.regex.Pattern.compile("(?<=^|[\\s:=])/(work|tmp)(?=/|\\s|$)").matcher(script)
                    .replaceAll(m -> java.util.regex.Matcher.quoteReplacement(to.get(m.group())));
        }
        return script;
    }

    List<String> processCommand(Lang lang, String script, Path dir, Path tmp) {
        List<String> cmd = new ArrayList<>();
        if (onPath("setsid")) cmd.add("setsid");
        if (root) cmd.addAll(dropPrivileges());
        cmd.addAll(List.of("prlimit", "--nproc=" + (root ? 64 : 1024), "--fsize=" + 32L * 1024 * 1024, "--core=0", "--nofile=256", "--"));
        String home = boxed ? "/tmp" : tmp.toAbsolutePath().toString();
        if (boxed) {
            cmd.addAll(boxBase());
            cmd.addAll(List.of("--new-session", "--bind", tmp.toAbsolutePath().toString(), "/tmp",
                    "--dir", "/work", "--ro-bind", dir.toAbsolutePath().toString(), "/work", "--chdir", "/tmp", "--clearenv"));
            for (var e : sandboxEnv(home).entrySet()) cmd.addAll(List.of("--setenv", e.getKey(), e.getValue()));
        }
        cmd.addAll(List.of("sh", "-c", processScript(lang, script, boxed, dir, tmp)));
        return cmd;
    }

    static Map<String, String> sandboxEnv(String home) {
        Map<String, String> env = new LinkedHashMap<>();
        env.put("PATH", System.getenv().getOrDefault("PATH", "/usr/local/bin:/usr/bin:/bin"));
        env.put("HOME", home);
        env.put("LANG", "C.UTF-8");
        env.put("CS_OUT", home);
        env.put("DOTNET_CLI_TELEMETRY_OPTOUT", "1");
        env.put("DOTNET_NOLOGO", "1");
        env.put("DOTNET_PROCESSOR_COUNT", "1");
        env.put("DOTNET_GCHeapHardLimit", "0x8000000");
        env.put("DOTNET_TieredPGO", "0");
        env.put("DOTNET_EnableWriteXorExecute", "0");
        env.put("UV_THREADPOOL_SIZE", "2");
        return env;
    }

    String execute(Lang lang, String source, String stdin, String setup) {
        Path dir = null, tmp = null;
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
            ProcessBuilder pb;
            if (process) {
                tmp = Files.createTempDirectory("codeck-tmp-", PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwxrwxrwx")));
                tmp.toFile().setWritable(true, false);
                pb = new ProcessBuilder(processCommand(lang, lang.script().formatted(lang.runSeconds()), dir, tmp)).directory(tmp.toFile());
                pb.environment().clear();
                pb.environment().putAll(sandboxEnv(tmp.toAbsolutePath().toString()));
            } else {
                pb = new ProcessBuilder(dockerCommand(lang, dir, name));
            }
            Process p = pb.start();
            try (OutputStream in = p.getOutputStream()) { in.write(stdin.getBytes(StandardCharsets.UTF_8)); } catch (IOException ignored) { }
            Capture out = new Capture(p.getInputStream(), MAX_OUTPUT), err = new Capture(p.getErrorStream(), MAX_OUTPUT);
            out.start(); err.start();
            int wall = process ? lang.wallSeconds() * 3 : lang.wallSeconds();
            boolean finished = p.waitFor(wall, TimeUnit.SECONDS);
            if (!finished || out.overflow || err.overflow) {
                if (process) p.descendants().forEach(ProcessHandle::destroyForcibly);
                else new ProcessBuilder(docker, "kill", name).start().waitFor(10, TimeUnit.SECONDS);
                p.destroyForcibly();
            }
            if (process) reap(p);
            out.join(2000); err.join(2000);
            long ms = (System.nanoTime() - start) / 1_000_000;
            if (out.overflow || err.overflow) return result("OUTPUT_LIMIT", out.text(), "Saída acima de " + MAX_OUTPUT / 1024 + " KB", null, ms);
            if (!finished) return result("TIMEOUT", out.text(), "Tempo limite excedido", null, ms);
            int code = p.exitValue();
            String stderr = err.text();
            if (!process && (code == 125 || stderr.contains("Unable to find image") || stderr.startsWith("docker:"))) return result("UNAVAILABLE", "", "", null, ms);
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
            if (tmp != null) deleteQuietly(tmp);
        }
    }

    String executeBatch(Lang lang, String source, List<String> stdins, String setup) {
        if (stdins.size() > MAX_BATCH || stdins.stream().anyMatch(x -> x.length() > MAX_STDIN)) return result("REJECTED", "", "Entradas acima do limite", null, 0);
        if (!process) {
            List<String> runs = new ArrayList<>();
            for (String in : stdins) {
                String r = execute(lang, source, in, setup);
                if (r.startsWith("{\"status\":\"COMPILE_ERROR\"") || r.startsWith("{\"status\":\"UNAVAILABLE\"") || r.startsWith("{\"status\":\"REJECTED\"")) return r.substring(0, r.length() - 1) + ",\"runs\":[]}";
                runs.add(r);
                if (!r.startsWith("{\"status\":\"OK\"")) break;
            }
            return "{\"status\":\"OK\",\"runs\":[" + String.join(",", runs) + "]}";
        }
        Path dir = null, tmp = null;
        long start = System.nanoTime();
        try {
            dir = Files.createTempDirectory("codeck-exec-", PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwxr-xr-x")));
            Files.writeString(dir.resolve(lang.file()), source, StandardCharsets.UTF_8);
            if ("query.sql".equals(lang.file())) {
                Files.writeString(dir.resolve("setup.sql"), setup == null ? "" : setup, StandardCharsets.UTF_8);
                Files.writeString(dir.resolve("runner.py"), SQL_RUNNER, StandardCharsets.UTF_8);
            }
            for (int k = 0; k < stdins.size(); k++) Files.writeString(dir.resolve("in" + k), stdins.get(k), StandardCharsets.UTF_8);
            try (var files = Files.list(dir)) { for (Path f : files.toList()) f.toFile().setReadable(true, false); }
            tmp = Files.createTempDirectory("codeck-tmp-", PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwxrwxrwx")));
            tmp.toFile().setWritable(true, false);
            StringBuilder script = new StringBuilder();
            if (!lang.compile().isEmpty()) script.append(lang.compile()).append("; ");
            String run = lang.run().formatted(lang.runSeconds());
            for (int k = 0; k < stdins.size(); k++) {
                script.append(run).append(" < /work/in").append(k).append(" > /tmp/out").append(k).append(" 2> /tmp/err").append(k)
                        .append("; c=$?; echo $c > /tmp/code").append(k).append("; [ $c -eq 0 ] || exit 0; ");
            }
            script.append("exit 0");
            ProcessBuilder pb = new ProcessBuilder(processCommand(lang, script.toString(), dir, tmp)).directory(tmp.toFile());
            pb.environment().clear();
            pb.environment().putAll(sandboxEnv(tmp.toAbsolutePath().toString()));
            Process p = pb.start();
            p.getOutputStream().close();
            Capture out = new Capture(p.getInputStream(), MAX_OUTPUT), err = new Capture(p.getErrorStream(), MAX_OUTPUT);
            out.start(); err.start();
            boolean finished = p.waitFor(lang.wallSeconds() * 3L + (long) stdins.size() * (lang.runSeconds() + 2), TimeUnit.SECONDS);
            if (!finished) {
                p.descendants().forEach(ProcessHandle::destroyForcibly);
                p.destroyForcibly();
            }
            reap(p);
            out.join(2000); err.join(2000);
            long ms = (System.nanoTime() - start) / 1_000_000;
            if (finished && p.exitValue() == COMPILE_ERROR_EXIT) return result("COMPILE_ERROR", out.text(), err.text(), COMPILE_ERROR_EXIT, ms).replaceFirst("}$", ",\"runs\":[]}");
            List<String> runs = new ArrayList<>();
            for (int k = 0; k < stdins.size(); k++) {
                Path codeFile = tmp.resolve("code" + k);
                byte[] stdout = readHead(tmp.resolve("out" + k)), stderr = readHead(tmp.resolve("err" + k));
                String o = new String(stdout, 0, Math.min(stdout.length, MAX_OUTPUT), StandardCharsets.UTF_8);
                String e = new String(stderr, 0, Math.min(stderr.length, MAX_OUTPUT), StandardCharsets.UTF_8);
                if (!Files.exists(codeFile)) {
                    if (Files.exists(tmp.resolve("out" + k)) || !finished) runs.add(result("TIMEOUT", o, "Tempo limite excedido", null, ms));
                    break;
                }
                int code = Integer.parseInt(Files.readString(codeFile).trim());
                if (stdout.length > MAX_OUTPUT || stderr.length > MAX_OUTPUT) runs.add(result("OUTPUT_LIMIT", o, "Saída acima de " + MAX_OUTPUT / 1024 + " KB", null, ms));
                else if (code == 137 || code == 124) runs.add(result("TIMEOUT", o, "Tempo limite de " + lang.runSeconds() + " s excedido (ou memória esgotada)", code, ms));
                else if (code != 0) runs.add(result("RUNTIME_ERROR", o, e, code, ms));
                else runs.add(result("OK", o, e, 0, ms));
                if (code != 0) break;
            }
            if (runs.isEmpty()) return result(finished ? "RUNTIME_ERROR" : "TIMEOUT", out.text(), err.text(), finished ? p.exitValue() : null, ms).replaceFirst("}$", ",\"runs\":[]}");
            return "{\"status\":\"OK\",\"durationMs\":" + ms + ",\"runs\":[" + String.join(",", runs) + "]}";
        } catch (IOException | NumberFormatException e) {
            return result("UNAVAILABLE", "", "", null, 0).replaceFirst("}$", ",\"runs\":[]}");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return result("UNAVAILABLE", "", "", null, 0).replaceFirst("}$", ",\"runs\":[]}");
        } finally {
            if (dir != null) deleteQuietly(dir);
            if (tmp != null) deleteQuietly(tmp);
        }
    }

    static void reap(Process p) {
        String group = "-" + p.pid();
        try {
            for (int i = 0; i < 100; i++) {
                if (i % 5 == 0) new ProcessBuilder("kill", "-KILL", "--", group).redirectErrorStream(true).start().waitFor(5, TimeUnit.SECONDS);
                if (!groupAlive(p.pid())) return;
                Thread.sleep(50);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception ignored) {
        }
    }

    static boolean groupAlive(long pgid) {
        try (var dirs = Files.list(Path.of("/proc"))) {
            return dirs.filter(d -> d.getFileName().toString().chars().allMatch(Character::isDigit)).anyMatch(d -> {
                try {
                    String stat = Files.readString(d.resolve("stat"));
                    String[] f = stat.substring(stat.lastIndexOf(')') + 2).split(" ");
                    return Long.parseLong(f[2]) == pgid;
                } catch (Exception e) {
                    return false;
                }
            });
        } catch (IOException e) {
            return false;
        }
    }

    static byte[] readHead(Path f) throws IOException {
        if (!Files.exists(f)) return new byte[0];
        try (InputStream in = Files.newInputStream(f)) { return in.readNBytes(MAX_OUTPUT + 1); }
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
