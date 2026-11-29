package br.com.ck.codeck.executor;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;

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

    /** Isolamento real: só roda onde o Docker e as imagens estão disponíveis (CODECK_EXECUTOR_IT=1). */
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
        String compile = s.execute(ExecutorServer.LANGS.get("java"), "public class Main { void x( }", "", null);
        assertTrue(compile.contains("COMPILE_ERROR"), compile);
        String mem = s.execute(py, "x = bytearray(512*1024*1024)", "", null);
        assertFalse(mem.contains("\"status\":\"OK\""), mem);
    }
}
