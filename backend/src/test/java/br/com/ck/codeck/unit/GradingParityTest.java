package br.com.ck.codeck.unit;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.content.StudentViews;
import br.com.ck.codeck.study.Grader;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/** Mesmos casos usados pelo frontend (src/lib/grading.test.ts): correção online e chave offline concordam. */
class GradingParityTest {
    @Test
    void casosCompartilhados() throws Exception {
        JsonNode file = Json.read(Files.readString(Path.of("src/test/resources/grading-cases.json")));
        int n = 0;
        for (JsonNode c : file.path("cases")) {
            JsonNode ex = c.path("exercise");
            assertThat(Grader.check(ex, c.path("answer"))).as(ex.path("id").asText() + " " + c.path("answer")).isEqualTo(c.path("expected").asBoolean());
            assertThat(StudentViews.offlineKey(ex)).as("offlineKey " + ex.path("id").asText()).isEqualTo(c.path("offlineKey"));
            n++;
        }
        assertThat(n).isGreaterThanOrEqualTo(18);
    }
}
