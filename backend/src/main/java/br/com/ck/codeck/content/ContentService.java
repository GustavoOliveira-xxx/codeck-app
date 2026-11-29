package br.com.ck.codeck.content;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Ids;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.common.Times;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Catálogo versionado. Fluxo: rascunho (DRAFT) → validação (VALIDATED) → prévia → publicação (PUBLISHED).
 * Versões publicadas são imutáveis e continuam carregáveis para corrigir tentativas antigas (SUPERSEDED).
 * A publicação é independente do build: o índice em memória é recarregado na hora e conferido a cada minuto.
 */
@Service
public class ContentService {
    private static final Logger log = LoggerFactory.getLogger(ContentService.class);
    public static final String DIAGNOSTIC_ID = "diagnostico-geral";
    public static final String TRACKS_ID = "trilhas";

    private final JdbcClient db;
    private final Clock clock;
    private final Map<String, CourseIndex> versionCache = new ConcurrentHashMap<>();
    private volatile Map<String, Integer> published = Map.of();
    private volatile Map<String, String> statusById = Map.of();
    private volatile Map<String, String> kindById = Map.of();

    public ContentService(JdbcClient db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    public record VersionInfo(String contentId, int version, String status, String checksum, List<String> errors, String source,
                              Instant createdAt, Instant publishedAt) {}

    // ---------------- leitura publicada ----------------

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void refresh() {
        Map<String, Integer> pub = new HashMap<>();
        Map<String, String> status = new HashMap<>();
        Map<String, String> kinds = new HashMap<>();
        db.sql("SELECT id, kind, status, published_version FROM content_items").query().listOfRows().forEach(r -> {
            String id = (String) r.get("id");
            kinds.put(id, (String) r.get("kind"));
            status.put(id, (String) r.get("status"));
            if (r.get("published_version") != null) pub.put(id, ((Number) r.get("published_version")).intValue());
        });
        published = Map.copyOf(pub);
        statusById = Map.copyOf(status);
        kindById = Map.copyOf(kinds);
    }

    /** Cursos ativos (não arquivados) com versão publicada, na ordem do catálogo. */
    public List<CourseIndex> publishedCourses() {
        List<CourseIndex> out = new ArrayList<>();
        for (String id : catalogOrder()) {
            if (!"COURSE".equals(kindById.get(id)) || !"ACTIVE".equals(statusById.get(id))) continue;
            Integer v = published.get(id);
            if (v != null) out.add(version(id, v));
        }
        return out;
    }

    private List<String> catalogOrder() {
        List<String> preferred = List.of("java", "javascript", "typescript", "python", "c", "cpp", "csharp", "sql", "html", "css", "git");
        Set<String> ids = new LinkedHashSet<>();
        for (String p : preferred) if (published.containsKey(p)) ids.add(p);
        published.keySet().stream().sorted().forEach(ids::add);
        return new ArrayList<>(ids);
    }

    public Optional<CourseIndex> publishedCourse(String id) {
        Integer v = published.get(id);
        if (v == null || !"COURSE".equals(kindById.get(id))) return Optional.empty();
        return Optional.of(version(id, v));
    }

    public boolean archived(String id) { return "ARCHIVED".equals(statusById.get(id)); }

    /** Curso publicado e ativo (para estudo). Cursos arquivados saem do catálogo, mas o histórico permanece. */
    public CourseIndex requireActiveCourse(String id) {
        return publishedCourse(id).filter(c -> !archived(id)).orElseThrow(() -> ApiException.notFound("Curso"));
    }

    public Optional<CourseIndex.LessonRef> findPublishedLesson(String lessonId) {
        for (CourseIndex c : publishedCourses()) {
            Optional<CourseIndex.LessonRef> l = c.lesson(lessonId);
            if (l.isPresent()) return l;
        }
        return Optional.empty();
    }

    public Optional<JsonNode> publishedDocument(String id) {
        Integer v = published.get(id);
        if (v == null) return Optional.empty();
        return Optional.of(loadDocument(id, v));
    }

    public Optional<Integer> publishedVersion(String id) { return Optional.ofNullable(published.get(id)); }

    /** Carrega (com cache) qualquer versão já criada; usado também para corrigir eventos antigos. */
    public CourseIndex version(String id, int version) {
        return versionCache.computeIfAbsent(id + "@" + version, k -> new CourseIndex(loadDocument(id, version)));
    }

    private JsonNode loadDocument(String id, int version) {
        String doc = db.sql("SELECT document FROM content_versions WHERE content_id = ? AND version = ?").params(id, version)
                .query(String.class).optional().orElseThrow(() -> ApiException.notFound("Versão de conteúdo"));
        return Json.read(doc);
    }

    public Map<String, Set<String>> publishedModules() {
        Map<String, Set<String>> out = new HashMap<>();
        for (CourseIndex c : publishedCourses()) {
            Set<String> mods = new LinkedHashSet<>();
            c.modules().stream().filter(CourseIndex.ModuleRef::available).forEach(m -> mods.add(m.id()));
            out.put(c.id(), mods);
        }
        return out;
    }

    // ---------------- autoria ----------------

    public record ImportResult(String contentId, int version, String status, boolean created, List<String> errors) {}

    /** Importa um documento como rascunho. Mesmo conteúdo reimportado é idempotente; versão publicada não pode ser alterada. */
    @Transactional
    public ImportResult importDraft(JsonNode doc, String source, String userId) {
        String kind = ContentValidator.kindOf(doc);
        if ("UNKNOWN".equals(kind)) throw ApiException.badRequest("invalid_content", "Documento sem modules, questions ou tracks");
        String id = "TRACKS".equals(kind) ? TRACKS_ID : doc.path("id").asText("");
        if (id.isBlank() || !id.matches("^[a-z0-9][a-z0-9-]*$")) throw ApiException.badRequest("invalid_content", "id ausente ou inválido");
        if (!doc.path("version").canConvertToInt() || doc.path("version").asInt() < 1) throw ApiException.badRequest("invalid_content", "version deve ser inteiro >= 1");
        int version = doc.path("version").asInt();
        String text = Json.write(doc);
        String checksum = Ids.sha256(text);
        Instant now = clock.instant();
        Optional<Map<String, Object>> item = db.sql("SELECT kind FROM content_items WHERE id = ?").param(id).query().listOfRows().stream().findFirst();
        if (item.isEmpty()) {
            db.sql("INSERT INTO content_items (id, kind, status, updated_at) VALUES (?, ?, 'ACTIVE', ?)").params(id, kind, Times.ts(now)).update();
        } else if (!kind.equals(item.get().get("kind"))) {
            throw ApiException.conflict("kind_mismatch", "O id " + id + " já pertence a outro tipo de conteúdo");
        }
        Optional<VersionInfo> existing = versionInfo(id, version);
        if (existing.isPresent()) {
            VersionInfo v = existing.get();
            if (v.checksum().equals(checksum)) return new ImportResult(id, version, v.status(), false, v.errors());
            if (!"DRAFT".equals(v.status()) && !"VALIDATED".equals(v.status()) && !"REJECTED".equals(v.status())) {
                throw ApiException.conflict("version_immutable", "A versão " + version + " de " + id + " já foi publicada. Aumente o campo version.");
            }
            db.sql("UPDATE content_versions SET document = ?, checksum = ?, status = 'DRAFT', validation_errors = NULL, source = ?, created_by = ?, created_at = ? WHERE content_id = ? AND version = ?")
                    .params(text, checksum, source, userId, Times.ts(now), id, version).update();
            versionCache.remove(id + "@" + version);
            return new ImportResult(id, version, "DRAFT", false, List.of());
        }
        Integer pub = published.get(id);
        if (pub == null) pub = db.sql("SELECT published_version FROM content_items WHERE id = ?").param(id).query(Integer.class).optional().orElse(null);
        if (pub != null && version <= pub) {
            throw ApiException.conflict("version_too_low", "A versão publicada de " + id + " é " + pub + ". Use version > " + pub + ".");
        }
        db.sql("INSERT INTO content_versions (content_id, version, status, document, checksum, source, created_by, created_at) VALUES (?, ?, 'DRAFT', ?, ?, ?, ?, ?)")
                .params(id, version, text, checksum, source, userId, Times.ts(now)).update();
        return new ImportResult(id, version, "DRAFT", true, List.of());
    }

    @Transactional
    public VersionInfo validate(String id, int version) {
        VersionInfo v = versionInfo(id, version).orElseThrow(() -> ApiException.notFound("Versão de conteúdo"));
        JsonNode doc = loadDocument(id, version);
        List<String> errors = TRACKS_ID.equals(id) ? ContentValidator.validateTracks(doc, publishedModules()) : ContentValidator.validate(doc);
        if (!"PUBLISHED".equals(v.status()) && !"SUPERSEDED".equals(v.status())) {
            db.sql("UPDATE content_versions SET status = ?, validation_errors = ? WHERE content_id = ? AND version = ?")
                    .params(errors.isEmpty() ? "VALIDATED" : "DRAFT", errors.isEmpty() ? null : Json.write(errors), id, version).update();
        }
        return versionInfo(id, version).orElseThrow();
    }

    @Transactional
    public VersionInfo publish(String id, int version, String userId) {
        VersionInfo v = validate(id, version);
        if (!v.errors().isEmpty()) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "validation_failed", "Corrija os erros de validação antes de publicar", v.errors());
        if ("PUBLISHED".equals(v.status())) return v;
        if ("SUPERSEDED".equals(v.status())) throw ApiException.conflict("superseded", "Versão substituída não pode voltar a ser publicada; crie uma nova versão");
        Integer current = db.sql("SELECT published_version FROM content_items WHERE id = ?").param(id).query(Integer.class).optional().orElse(null);
        if (current != null && version <= current) throw ApiException.conflict("version_too_low", "Publique uma versão maior que " + current);
        Instant now = clock.instant();
        if (current != null) {
            db.sql("UPDATE content_versions SET status = 'SUPERSEDED' WHERE content_id = ? AND version = ?").params(id, current).update();
        }
        db.sql("UPDATE content_versions SET status = 'PUBLISHED', published_by = ?, published_at = ? WHERE content_id = ? AND version = ?")
                .params(userId, Times.ts(now), id, version).update();
        db.sql("UPDATE content_items SET published_version = ?, status = 'ACTIVE', archived_at = NULL, updated_at = ? WHERE id = ?")
                .params(version, Times.ts(now), id).update();
        audit(userId, "content.publish", id + "@" + version);
        refresh();
        log.info("Conteúdo publicado: {} v{}", id, version);
        return versionInfo(id, version).orElseThrow();
    }

    @Transactional
    public void archive(String id, String userId) {
        int n = db.sql("UPDATE content_items SET status = 'ARCHIVED', archived_at = ?, updated_at = ? WHERE id = ? AND kind = 'COURSE'")
                .params(Times.ts(clock.instant()), Times.ts(clock.instant()), id).update();
        if (n == 0) throw ApiException.notFound("Curso");
        audit(userId, "content.archive", id);
        refresh();
    }

    @Transactional
    public void unarchive(String id, String userId) {
        db.sql("UPDATE content_items SET status = 'ACTIVE', archived_at = NULL, updated_at = ? WHERE id = ?").params(Times.ts(clock.instant()), id).update();
        audit(userId, "content.unarchive", id);
        refresh();
    }

    public Optional<VersionInfo> versionInfo(String id, int version) {
        return db.sql("SELECT content_id, version, status, checksum, validation_errors, source, created_at, published_at FROM content_versions WHERE content_id = ? AND version = ?")
                .params(id, version).query((rs, i) -> toInfo(rs)).optional();
    }

    public List<VersionInfo> versions(String id) {
        return db.sql("SELECT content_id, version, status, checksum, validation_errors, source, created_at, published_at FROM content_versions WHERE content_id = ? ORDER BY version DESC")
                .param(id).query((rs, i) -> toInfo(rs)).list();
    }

    public JsonNode document(String id, int version) { return loadDocument(id, version); }

    public List<Map<String, Object>> items() {
        return db.sql("SELECT id, kind, status, published_version, archived_at, updated_at FROM content_items ORDER BY kind, id").query().listOfRows();
    }

    @SuppressWarnings("unchecked")
    private VersionInfo toInfo(java.sql.ResultSet rs) throws java.sql.SQLException {
        String errs = rs.getString("validation_errors");
        List<String> errors = errs == null ? List.of() : Json.read(errs, List.class);
        return new VersionInfo(rs.getString("content_id"), rs.getInt("version"), rs.getString("status"), rs.getString("checksum"), errors,
                rs.getString("source"), Times.instant(rs.getTimestamp("created_at")), Times.instant(rs.getTimestamp("published_at")));
    }

    public void audit(String actor, String action, String target) {
        db.sql("INSERT INTO audit_log (id, actor_id, action, target, created_at) VALUES (?, ?, ?, ?, ?)")
                .params(Ids.uuid(), actor, action, target, Times.ts(clock.instant())).update();
    }
}
