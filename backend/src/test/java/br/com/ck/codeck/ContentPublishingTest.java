package br.com.ck.codeck;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.support.Answers;
import br.com.ck.codeck.support.Client;
import br.com.ck.codeck.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ContentPublishingTest extends IntegrationTest {

    @Test
    void catalogoTemOnzeCursosComDisponibilidadePorModuloEIdioma() {
        JsonNode catalog = client().get("/api/catalog").json();
        assertThat(catalog.size()).isEqualTo(11);
        for (JsonNode c : catalog) {
            assertThat(c.path("lessonCount").asInt()).as(c.path("id").asText()).isGreaterThan(0);
            c.path("modules").forEach(m -> assertThat(m.path("languages").size()).isGreaterThan(0));
        }
        JsonNode java = null;
        for (JsonNode c : catalog) if ("java".equals(c.path("id").asText())) java = c;
        int maxLessons = 0;
        for (JsonNode c : catalog) maxLessons = Math.max(maxLessons, c.path("lessonCount").asInt());
        assertThat(java.path("lessonCount").asInt()).as("Java é o percurso mais aprofundado").isEqualTo(maxLessons);
        assertThat(client().get("/api/tracks").json().size()).isEqualTo(6);
    }

    @Test
    void modeloDoEstudanteNaoExpoeGabarito() {
        JsonNode lesson = client().get("/api/lessons/html-estrutura").json();
        String raw = lesson.toString();
        for (JsonNode ex : lesson.path("exercises")) {
            assertThat(ex.has("answer")).isFalse();
            assertThat(ex.has("explanation")).isFalse();
            assertThat(ex.has("accept")).isFalse();
            assertThat(ex.has("bugLine")).isFalse();
            assertThat(ex.has("offlineKey") || "code".equals(ex.path("type").asText())).isTrue();
        }
        assertThat(raw).doesNotContain("\"feedback\"");
    }

    @Test
    void rascunhoValidacaoPreviaPublicacaoVersaoImutavelEArquivamento() {
        Client admin = login("admin@codeck.local", "codeck-test-123");
        ObjectNode doc = (ObjectNode) Answers.course("git").deepCopy();
        // Versão publicada não pode ser alterada sem aumentar version.
        doc.put("changelog", "x");
        assertThat(admin.post("/api/admin/content/import", doc).json().path("error").asText()).isIn("version_immutable", "version_too_low");
        // Rascunho inválido: erros acionáveis e publicação bloqueada.
        // Próxima versão a partir da publicada (os cursos evoluem; o teste não pode fixar números).
        int next = doc.path("version").asInt() + 1;
        doc.put("version", next);
        ((ObjectNode) doc.path("modules").get(0).path("units").get(0).path("lessons").get(0).path("exercises").get(0)).put("competency", "inexistente");
        doc.remove("changelog");
        JsonNode imported = admin.post("/api/admin/content/import", doc).json();
        assertThat(imported.path("status").asText()).isEqualTo("DRAFT");
        JsonNode validated = admin.post("/api/admin/content/git/versions/" + next + "/validate", null).json();
        assertThat(validated.path("errors").toString()).contains("competência inexistente");
        Client.Res blocked = admin.post("/api/admin/content/git/versions/" + next + "/publish", null);
        assertThat(blocked.status()).isEqualTo(422);
        // Corrige, valida, pré-visualiza e publica sem rebuild.
        ObjectNode fixed = (ObjectNode) Answers.course("git").deepCopy();
        fixed.put("version", next);
        fixed.set("changelog", Json.object().put("pt-BR", "Revisão de textos").put("en", "Text review"));
        admin.post("/api/admin/content/import", fixed);
        assertThat(admin.post("/api/admin/content/git/versions/" + next + "/validate", null).json().path("status").asText()).isEqualTo("VALIDATED");
        assertThat(admin.get("/api/admin/content/git/versions/" + next + "/preview").json().path("lessons").size()).isGreaterThan(0);
        assertThat(admin.post("/api/admin/content/git/versions/" + next + "/publish", null).json().path("status").asText()).isEqualTo("PUBLISHED");
        assertThat(client().get("/api/courses/git").json().path("version").asInt()).isEqualTo(next);
        JsonNode versions = admin.get("/api/admin/content/git/versions").json();
        assertThat(versions.toString()).contains("SUPERSEDED");
        // Arquivar tira do catálogo e preserva histórico; reativar devolve.
        assertThat(admin.post("/api/admin/content/git/archive", null).status()).isEqualTo(204);
        assertThat(client().get("/api/catalog").json().toString()).doesNotContain("\"id\":\"git\"");
        assertThat(client().get("/api/courses/git").status()).isEqualTo(404);
        assertThat(admin.get("/api/admin/content/git/versions").json().size()).isEqualTo(2);
        admin.post("/api/admin/content/git/unarchive", null);
        assertThat(client().get("/api/courses/git").status()).isEqualTo(200);
    }

    @Test
    void tentativaAntigaECorrigidaPelaVersaoEmQueFoiFeita() {
        Client admin = login("admin@codeck.local", "codeck-test-123");
        Client c = signedUp(uniqueEmail());
        ObjectNode v2 = (ObjectNode) Answers.course("css").deepCopy();
        int published = v2.path("version").asInt();
        v2.put("version", published + 1);
        JsonNode ex = v2.path("modules").get(0).path("units").get(0).path("lessons").get(0).path("exercises").get(0);
        String lessonId = v2.path("modules").get(0).path("units").get(0).path("lessons").get(0).path("id").asText();
        JsonNode v1Answer = Answers.correct(ex);
        admin.post("/api/admin/content/import", v2);
        admin.post("/api/admin/content/css/versions/" + (published + 1) + "/publish", null);
        // Evento offline gerado na versão anterior continua corrigido pelo gabarito daquela versão.
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("clientEventId", "ev-old-version-" + System.nanoTime());
        body.put("exerciseId", ex.path("id").asText());
        body.put("answer", v1Answer);
        body.put("courseVersion", published);
        JsonNode r = c.post("/api/lessons/" + lessonId + "/attempts", body).json();
        assertThat(r.path("courseVersion").asInt()).isEqualTo(published);
        assertThat(r.path("correct").asBoolean()).isTrue();
    }
}
