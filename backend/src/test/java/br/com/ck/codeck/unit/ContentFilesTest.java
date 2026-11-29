package br.com.ck.codeck.unit;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.content.ContentValidator;
import br.com.ck.codeck.content.CourseIndex;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

class ContentFilesTest {
    @Test
    void todosOsArquivosDoRepositorioSaoValidos() throws Exception {
        try (Stream<Path> files = Files.list(Path.of("../content/courses"))) {
            for (Path f : files.filter(p -> p.toString().endsWith(".json")).toList()) {
                List<String> errors = ContentValidator.validate(Json.read(Files.readString(f)));
                assertThat(errors).as(f.getFileName().toString()).isEmpty();
            }
        }
        assertThat(ContentValidator.validate(Json.read(Files.readString(Path.of("../content/diagnostic.json"))))).isEmpty();
        assertThat(ContentValidator.validate(Json.read(Files.readString(Path.of("../content/tracks.json"))))).isEmpty();
    }

    @Test
    void primeiraAulaDoPrototipoMantemIdEstavel() throws Exception {
        CourseIndex html = new CourseIndex(Json.read(Files.readString(Path.of("../content/courses/html.json"))));
        assertThat(html.lessons().get(0).id()).isEqualTo("html-estrutura");
    }

    @Test
    void errosSaoAcionaveis() throws Exception {
        ObjectNode doc = (ObjectNode) Json.read(Files.readString(Path.of("../content/courses/python.json")));
        ObjectNode ex = (ObjectNode) doc.path("modules").get(0).path("units").get(0).path("lessons").get(0).path("exercises").get(0);
        ex.put("difficulty", 9);
        ex.remove("explanation");
        doc.put("completeness", "talvez");
        List<String> errors = ContentValidator.validate(doc);
        assertThat(errors).anyMatch(e -> e.contains("exercises[0].difficulty"));
        assertThat(errors).anyMatch(e -> e.contains("exercises[0].explanation: texto obrigatório ausente"));
        assertThat(errors).anyMatch(e -> e.startsWith("completeness"));
    }
}
