package br.com.ck.codeck;

import br.com.ck.codeck.support.Client;
import br.com.ck.codeck.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Configuração da hospedagem (Render, imagem única): a API serve o app na mesma origem, inclusive na raiz, e a
 * primeira versão sem provedor de e-mail deixa a conta entrar sem confirmar o e-mail.
 */
class HostingTest extends IntegrationTest {
    static final Path DIST = dist();

    static Path dist() {
        try {
            Path d = Files.createTempDirectory("codeck-dist");
            Files.writeString(d.resolve("index.html"), "<!doctype html><title>CodeCK</title>");
            Files.writeString(d.resolve("sw.js"), "// sw");
            return d;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("codeck.frontend-dist", DIST::toString);
        r.add("codeck.mail.require-verification", () -> "false");
        r.add("codeck.dev.outbox-endpoint", () -> "false");
    }

    @Test
    void raizERotasDoAppServemOIndexEOServiceWorker() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
        assertThat(mvc.perform(get("/aprender")).andReturn().getResponse().getContentAsString()).contains("<title>CodeCK</title>");
        assertThat(mvc.perform(get("/sw.js")).andReturn().getResponse().getContentAsString()).contains("// sw");
        mvc.perform(get("/api/inexistente")).andExpect(status().is4xxClientError());
    }

    @Test
    void semVerificacaoObrigatoriaAContaEntraDireto() {
        String email = uniqueEmail();
        Client c = client();
        Client.Res reg = c.post("/api/auth/register", registration(email));
        assertThat(reg.status()).isEqualTo(202);
        assertThat(reg.json().path("status").asText()).isEqualTo("can_login");
        Client.Res login = c.post("/api/auth/login", Map.of("email", email, "password", "senha-muito-boa-1"));
        assertThat(login.status()).isEqualTo(200);
        assertThat(c.get("/api/me/dashboard").status()).isEqualTo(200);
        // A ofensiva traz os dias recentes para o histórico da tela Aprender.
        assertThat(c.get("/api/me/dashboard").json().path("streak").has("recentDays")).isTrue();
    }

    @Test
    void caixaDeSaidaNaoFicaPublicaNaHospedagem() {
        String email = uniqueEmail();
        Client c = client();
        c.post("/api/auth/register", registration(email));
        assertThat(c.post("/api/auth/forgot-password", Map.of("email", email)).status()).isLessThan(300);
        // Sem isso, qualquer pessoa leria o link de redefinição de senha de outra conta.
        Client.Res outbox = client().get("/api/dev/outbox");
        assertThat(outbox.status()).isEqualTo(404);
    }
}
