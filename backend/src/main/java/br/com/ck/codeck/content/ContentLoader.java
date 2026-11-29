package br.com.ck.codeck.content;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.config.CodeckProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/**
 * Carga inicial do conteúdo do repositório (content/) pelo mesmo contrato de importação da administração.
 * Publica automaticamente versões novas e válidas; versões já publicadas não são alteradas.
 */
@Component
@Order(10)
public class ContentLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(ContentLoader.class);
    private final ContentService content;
    private final CodeckProperties props;

    public ContentLoader(ContentService content, CodeckProperties props) {
        this.content = content;
        this.props = props;
    }

    @Override
    public void run(ApplicationArguments args) {
        content.refresh();
        Path dir = Path.of(props.contentDir());
        if (!Files.isDirectory(dir)) {
            log.warn("Diretório de conteúdo não encontrado: {}", dir.toAbsolutePath());
            return;
        }
        List<Path> files = new ArrayList<>();
        Path courses = dir.resolve("courses");
        if (Files.isDirectory(courses)) {
            try (Stream<Path> s = Files.list(courses)) {
                s.filter(p -> p.toString().endsWith(".json")).sorted().forEach(files::add);
            } catch (IOException e) {
                log.warn("Falha ao listar cursos: {}", e.getMessage());
            }
        }
        files.add(dir.resolve("diagnostic.json"));
        files.add(dir.resolve("tracks.json"));
        for (Path f : files) {
            if (Files.isRegularFile(f)) load(f);
        }
    }

    public void load(Path file) {
        try {
            JsonNode doc = Json.read(Files.readString(file, StandardCharsets.UTF_8));
            ContentService.ImportResult r = content.importDraft(doc, "seed", null);
            int pub = content.publishedVersion(r.contentId()).orElse(0);
            if (!props.contentAutopublish() || r.version() <= pub) return;
            ContentService.VersionInfo v = content.validate(r.contentId(), r.version());
            if (!v.errors().isEmpty()) {
                log.warn("Conteúdo {} v{} não publicado: {} erro(s). Primeiros: {}", r.contentId(), r.version(), v.errors().size(),
                        v.errors().subList(0, Math.min(5, v.errors().size())));
                return;
            }
            content.publish(r.contentId(), r.version(), null);
        } catch (ApiException e) {
            log.warn("Conteúdo {} ignorado: {}", file.getFileName(), e.getMessage());
        } catch (Exception e) {
            log.warn("Falha ao carregar {}: {}", file.getFileName(), e.getMessage());
        }
    }
}
