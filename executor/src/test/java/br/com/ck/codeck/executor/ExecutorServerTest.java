package br.com.ck.codeck.executor;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ExecutorServerTest {
    @Test
    void jsonMinimo() {
        Map<String, String> m = MiniJson.parseFlat("{\"language\":\"java\",\"source\":\"a\\n\\\"b\\\" \\u00e9\",\"n\":3,\"x\":null}");
        assertEquals("java", m.get("language"));
        assertEquals("a\n\"b\" é", m.get("source"));
        assertEquals("3", m.get("n"));
        assertFalse(m.containsKey("x"));
        assertEquals("\"a\\nb\\\"\"", MiniJson.quote("a\nb\""));
    }

    static boolean docker() {
        try { return new ProcessBuilder("docker", "info").start().waitFor() == 0; } catch (Exception e) { return false; }
    }

    @Test
    void isolamentoComDocker() {
        Assumptions.assumeTrue("1".equals(System.getenv("CODECK_EXECUTOR_IT")) && docker(), "Docker indisponível");
        ExecutorServer s = new ExecutorServer("t", "docker", 2, 8);
        var py = ExecutorServer.LANGS.get("python");
        assertTrue(s.execute(py, "print(input()[::-1])", "abc", null).contains("\"stdout\":\"cba\\n\""));
        String net = s.execute(py, "import urllib.request\nurllib.request.urlopen('http://1.1.1.1', timeout=3)", "", null);
        assertTrue(net.contains("RUNTIME_ERROR"), net);
        String fs = s.execute(py, "open('/etc/passwd2','w')", "", null);
        assertTrue(fs.contains("Read-only"), fs);
        String loop = s.execute(ExecutorServer.LANGS.get("c"), "int main(){for(;;);}", "", null);
        assertTrue(loop.contains("TIMEOUT"), loop);
        String fork = s.execute(py, "import os\nfor i in range(500):\n  os.fork()", "", null);
        assertFalse(fork.contains("\"status\":\"OK\""), fork);
        String orphan = s.execute(py, "import os, time\nif os.fork() == 0:\n  time.sleep(30)\nprint('pai')", "", null);
        assertTrue(orphan.contains("\"stdout\":\"pai\\n\""), orphan);
        assertTrue(ProcessHandle.allProcesses().noneMatch(h -> h.info().commandLine().orElse("").contains("time.sleep(30)") || h.info().arguments().map(a -> String.join(" ", a).contains("main.py")).orElse(false) && h.info().command().orElse("").contains("python")), "processo filho sobreviveu");
        String compile = s.execute(ExecutorServer.LANGS.get("java"), "public class Main { void x( }", "", null);
        assertTrue(compile.contains("COMPILE_ERROR"), compile);
        String mem = s.execute(py, "x = bytearray(512*1024*1024)", "", null);
        assertFalse(mem.contains("\"status\":\"OK\""), mem);
    }

    static final Map<String, String> HELLO = Map.of(
            "java", "import java.util.Scanner;\npublic class Main { public static void main(String[] a) { System.out.println(new Scanner(System.in).nextLine().toUpperCase()); } }",
            "c", "#include <stdio.h>\nint main(){char s[64];scanf(\"%63s\",s);for(char*p=s;*p;p++)if(*p>='a'&&*p<='z')*p-=32;printf(\"%s\\n\",s);}",
            "cpp", "#include <iostream>\n#include <string>\n#include <algorithm>\nint main(){std::string s;std::cin>>s;std::transform(s.begin(),s.end(),s.begin(),::toupper);std::cout<<s<<\"\\n\";}",
            "csharp", "Console.WriteLine(Console.ReadLine()!.ToUpper());",
            "python", "print(input().upper())",
            "javascript", "const s = require('fs').readFileSync(0, 'utf8').trim(); console.log(s.toUpperCase());",
            "typescript", "const s: string = require('fs').readFileSync(0, 'utf8').trim(); console.log(s.toUpperCase());");

    static boolean nodeWithTypes() {
        try {
            return new ProcessBuilder("node", "-e", "const [a, b] = process.versions.node.split('.').map(Number); process.exit(a > 22 || (a === 22 && b >= 6) ? 0 : 1)").start().waitFor() == 0;
        } catch (Exception e) {
            return false;
        }
    }

    @Test
    void isolamentoPorProcesso() {
        Assumptions.assumeTrue(ExecutorServer.onPath("prlimit") && ExecutorServer.onPath("python3"), "prlimit ou python3 ausentes");
        ExecutorServer s = new ExecutorServer("t", "docker", 2, 8, true);
        for (var e : HELLO.entrySet()) {
            if (!ExecutorServer.onPath(ExecutorServer.TOOLS.get(e.getKey()))) continue;
            if (e.getKey().equals("typescript") && !nodeWithTypes()) continue;
            String r = s.execute(ExecutorServer.LANGS.get(e.getKey()), e.getValue(), "abc", null);
            assertTrue(r.contains("\"status\":\"OK\"") && r.contains("\"stdout\":\"ABC\\n\""), e.getKey() + ": " + r);
        }
        var jv = ExecutorServer.LANGS.get("java");
        String batch = s.executeBatch(jv, HELLO.get("java"), List.of("ab", "cd", "ef"), null);
        assertTrue(batch.contains("\"stdout\":\"AB\\n\"") && batch.contains("\"stdout\":\"CD\\n\"") && batch.contains("\"stdout\":\"EF\\n\""), batch);
        String batchCompile = s.executeBatch(jv, "public class Main { void x( }", List.of("a", "b"), null);
        assertTrue(batchCompile.startsWith("{\"status\":\"COMPILE_ERROR\"") && batchCompile.endsWith("\"runs\":[]}"), batchCompile);
        String batchFail = s.executeBatch(ExecutorServer.LANGS.get("python"), "n = int(input())\nprint(10 // n)", List.of("2", "0", "5"), null);
        assertTrue(batchFail.contains("\"stdout\":\"5\\n\"") && batchFail.contains("RUNTIME_ERROR") && !batchFail.contains("\"stdout\":\"2\\n\""), batchFail);
        String batchLoop = s.executeBatch(ExecutorServer.LANGS.get("c"), "int main(){for(;;);}", List.of("", ""), null);
        assertTrue(batchLoop.contains("TIMEOUT"), batchLoop);
        String sql = s.execute(ExecutorServer.LANGS.get("sql"), "SELECT nome FROM t ORDER BY id;", "", "CREATE TABLE t(id INT, nome TEXT); INSERT INTO t VALUES (2,'b'),(1,'a');");
        assertTrue(sql.contains("\"stdout\":\"a\\nb\\n\""), sql);
        var py = ExecutorServer.LANGS.get("python");
        if (s.isolation().equals("sandbox")) {
            String net = s.execute(py, "import urllib.request\nurllib.request.urlopen('http://1.1.1.1', timeout=3)", "", null);
            assertTrue(net.contains("RUNTIME_ERROR"), net);
            String fs = s.execute(py, "open('/etc/passwd2','w')", "", null);
            assertTrue(fs.contains("RUNTIME_ERROR"), fs);
        }
        String env = s.execute(py, "import os\nprint(sorted(k for k in os.environ if 'TOKEN' in k or 'PASSWORD' in k))", "", null);
        assertTrue(env.contains("\"stdout\":\"[]\\n\""), env);
        String loop = s.execute(ExecutorServer.LANGS.get("c"), "int main(){for(;;);}", "", null);
        assertTrue(loop.contains("TIMEOUT"), loop);
        String compile = s.execute(ExecutorServer.LANGS.get("java"), "public class Main { void x( }", "", null);
        assertTrue(compile.contains("COMPILE_ERROR"), compile);
        String mem = s.execute(py, "x = bytearray(512*1024*1024)", "", null);
        assertFalse(mem.contains("\"status\":\"OK\""), mem);
        if (!s.privileged()) return;
        String fork = s.execute(py, "import os\nfor i in range(500):\n  os.fork()", "", null);
        assertFalse(fork.contains("\"status\":\"OK\""), fork);
        String orphan = s.execute(py, "import os, time\nif os.fork() == 0:\n  time.sleep(30)\nprint('pai')", "", null);
        assertTrue(orphan.contains("\"stdout\":\"pai\\n\""), orphan);
        var vivos = ProcessHandle.allProcesses().filter(h -> h.info().command().orElse("").contains("python") && h.info().commandLine().orElse("").contains("main.py")).map(h -> h.pid() + " " + h.info().commandLine().orElse("")).toList();
        assertTrue(vivos.isEmpty(), "processo filho sobreviveu: " + vivos);
    }
}
