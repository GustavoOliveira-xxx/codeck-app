package br.com.ck.codeck;

import br.com.ck.codeck.identity.GoogleAuthService;
import br.com.ck.codeck.identity.GoogleIdTokenVerifier;
import br.com.ck.codeck.support.Answers;
import br.com.ck.codeck.support.Client;
import br.com.ck.codeck.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AuthAndIsolationTest extends IntegrationTest {
    @Autowired GoogleAuthService google;

    @Test
    void cadastroVerificacaoLoginESaida() {
        String email = uniqueEmail();
        Client c = client();
        assertThat(c.post("/api/auth/register", registration(email)).status()).isEqualTo(202);
        // Antes de verificar: login recusado com aviso específico (só para quem sabe a senha).
        Client.Res early = client().post("/api/auth/login", Map.of("email", email, "password", "senha-muito-boa-1"));
        assertThat(early.status()).isEqualTo(403);
        assertThat(early.json().path("error").asText()).isEqualTo("email_not_verified");
        String token = lastToken(email);
        assertThat(c.post("/api/auth/verify-email", Map.of("token", token)).json().path("authenticated").asBoolean()).isTrue();
        // Token de uso único.
        assertThat(client().post("/api/auth/verify-email", Map.of("token", token)).status()).isEqualTo(400);
        assertThat(me(c).path("email").asText()).isEqualTo(email);
        assertThat(c.post("/api/auth/logout", null).status()).isEqualTo(204);
        assertThat(me(c).path("authenticated").asBoolean()).isFalse();
        assertThat(login(email, "senha-muito-boa-1")).isNotNull();
    }

    @Test
    void respostasNaoRevelamSeOEmailExiste() {
        String email = uniqueEmail();
        signedUp(email);
        Client.Res again = client().post("/api/auth/register", registration(email));
        Client.Res fresh = client().post("/api/auth/register", registration(uniqueEmail()));
        assertThat(again.status()).isEqualTo(fresh.status()).isEqualTo(202);
        assertThat(again.raw()).isEqualTo(fresh.raw());
        Client.Res wrongPass = client().post("/api/auth/login", Map.of("email", email, "password", "senha-errada-xyz"));
        Client.Res noUser = client().post("/api/auth/login", Map.of("email", uniqueEmail(), "password", "senha-errada-xyz"));
        assertThat(wrongPass.status()).isEqualTo(noUser.status()).isEqualTo(401);
        assertThat(wrongPass.raw()).isEqualTo(noUser.raw());
        assertThat(client().post("/api/auth/forgot-password", Map.of("email", uniqueEmail())).status()).isEqualTo(202);
    }

    @Test
    void validacoesDeCadastro() {
        Map<String, Object> r = new java.util.HashMap<>(registration(uniqueEmail()));
        r.put("password", "curta");
        assertThat(client().post("/api/auth/register", r).json().path("error").asText()).isEqualTo("weak_password");
        r.put("password", "senha-muito-boa-1"); r.put("acceptTerms", false);
        assertThat(client().post("/api/auth/register", r).json().path("error").asText()).isEqualTo("terms_required");
        r.put("acceptTerms", true); r.put("ageGroup", "minor");
        assertThat(client().post("/api/auth/register", r).json().path("error").asText()).isEqualTo("guardian_consent_required");
        r.put("guardianConsent", true);
        assertThat(client().post("/api/auth/register", r).status()).isEqualTo(202);
    }

    @Test
    void limitaTentativasDeLogin() {
        String email = uniqueEmail();
        signedUp(email);
        Client c = client();
        int last = 0;
        for (int i = 0; i < 11; i++) last = c.post("/api/auth/login", Map.of("email", email, "password", "errada-123456")).status();
        assertThat(last).isEqualTo(429);
    }

    @Test
    void recuperacaoDeSenhaRevogaSessoes() {
        String email = uniqueEmail();
        Client old = signedUp(email);
        assertThat(client().post("/api/auth/forgot-password", Map.of("email", email)).status()).isEqualTo(202);
        String token = lastToken(email);
        assertThat(client().post("/api/auth/reset-password", Map.of("token", token, "password", "nova-senha-forte-9")).status()).isEqualTo(200);
        assertThat(me(old).path("authenticated").asBoolean()).isFalse();
        assertThat(client().post("/api/auth/reset-password", Map.of("token", token, "password", "outra-senha-forte-9")).status()).isEqualTo(400);
        login(email, "nova-senha-forte-9");
    }

    @Test
    void csrfObrigatorioEmRequisicoesQueAlteramEstado() {
        Client c = client();
        Client.Res r = c.postNoCsrf("/api/auth/login", Map.of("email", "x@y.z", "password", "123"));
        assertThat(r.status()).isEqualTo(403);
        assertThat(r.json().path("error").asText()).isEqualTo("csrf");
    }

    @Test
    void contaNaoAcessaDadosNemSessoesDeOutra() {
        Client a = signedUp(uniqueEmail());
        Client b = signedUp(uniqueEmail());
        String bSession = b.get("/api/auth/sessions").json().get(0).path("id").asText();
        assertThat(a.delete("/api/auth/sessions/" + bSession).status()).isEqualTo(404);
        assertThat(me(b).path("authenticated").asBoolean()).isTrue();
        // Pedido demo de B não aparece para A.
        String product = b.get("/api/demo/products").json().path("products").get(0).path("id").asText();
        String orderId = b.post("/api/demo/orders", Map.of("items", java.util.List.of(Map.of("productId", product, "quantity", 1)))).json().path("orderId").asText();
        assertThat(a.get("/api/demo/orders/" + orderId).status()).isEqualTo(404);
        // Papéis: estudante não acessa administração, painel comercial nem publicação.
        assertThat(a.get("/api/admin/metrics").status()).isEqualTo(403);
        assertThat(a.get("/api/demo/admin").status()).isEqualTo(403);
        assertThat(a.post("/api/admin/content/html/versions/" + Answers.course("html").path("version").asInt() + "/publish", null).status()).isEqualTo(403);
        assertThat(client().get("/api/me/dashboard").status()).isEqualTo(401);
    }

    @Test
    void editorNaoPublicaAdministradorPublica() {
        Client editor = login("editor@codeck.local", "codeck-test-123");
        assertThat(editor.get("/api/admin/metrics").status()).isEqualTo(200);
        assertThat(editor.post("/api/admin/content/html/versions/" + Answers.course("html").path("version").asInt() + "/publish", null).status()).isEqualTo(403);
        Client admin = login("admin@codeck.local", "codeck-test-123");
        assertThat(admin.post("/api/admin/content/html/versions/" + Answers.course("html").path("version").asInt() + "/publish", null).status()).isEqualTo(200);
    }

    @Test
    void googleVinculaPorEmailVerificadoEProtegeContraPreCadastro() {
        // Conta local com e-mail ainda não confirmado (poderia ter sido criada por terceiro).
        String email = uniqueEmail();
        assertThat(client().post("/api/auth/register", registration(email)).status()).isEqualTo(202);
        var u = google.linkOrCreate(new GoogleIdTokenVerifier.Claims("sub-" + email, email, true, "Fulana"));
        assertThat(u.emailVerified()).isTrue();
        assertThat(u.passwordHash()).as("senha do pré-cadastro invalidada").isNull();
        var again = google.linkOrCreate(new GoogleIdTokenVerifier.Claims("sub-" + email, email, true, "Fulana"));
        assertThat(again.id()).isEqualTo(u.id());
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> google.linkOrCreate(new GoogleIdTokenVerifier.Claims("sub-x", uniqueEmail(), false, "X")))
                .hasMessageContaining("não está verificado");
    }

    @Test
    void exportacaoEExclusaoExigemAutenticacaoRecente() {
        String email = uniqueEmail();
        Client c = signedUp(email);
        db.sql("UPDATE sessions SET auth_at = TIMESTAMP '2020-01-01 00:00:00' WHERE user_id = (SELECT id FROM users WHERE email = ?)").param(email).update();
        assertThat(c.get("/api/me/export").json().path("error").asText()).isEqualTo("reauth_required");
        assertThat(c.post("/api/auth/reauth", Map.of("password", "senha-muito-boa-1")).status()).isEqualTo(200);
        Client.Res export = c.get("/api/me/export");
        assertThat(export.status()).isEqualTo(200);
        assertThat(export.json().path("account").path("email").asText()).isEqualTo(email);
        assertThat(c.post("/api/me/delete", Map.of("confirmation", "nao")).status()).isEqualTo(400);
        assertThat(c.post("/api/me/delete", Map.of("confirmation", "EXCLUIR")).status()).isEqualTo(204);
        assertThat(client().post("/api/auth/login", Map.of("email", email, "password", "senha-muito-boa-1")).status()).isEqualTo(401);
        assertThat(db.sql("SELECT COUNT(*) FROM users WHERE email = ?").param(email).query(Integer.class).single()).isZero();
    }
}
