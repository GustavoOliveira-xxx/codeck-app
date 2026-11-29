package br.com.ck.codeck.admin;

import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import br.com.ck.codeck.content.StudentViews;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.identity.Role;
import br.com.ck.codeck.notify.NotificationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import br.com.ck.codeck.common.Json;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Autoria: importação JSON (automatizável), edição visual (o editor envia o documento completo), validação com erros
 * acionáveis, prévia no formato do estudante e publicação. Editor cria, valida e pré-visualiza; publicar e arquivar
 * exige administrador.
 */
@RestController
@RequestMapping("/api/admin/content")
@RequireRole({Role.EDITOR, Role.ADMIN})
@Tag(name = "Administração de conteúdo", description = "Fluxo rascunho → validação → prévia → publicação, versões e arquivamento")
public class AdminContentController {
    private final ContentService content;
    private final NotificationService notifications;

    public AdminContentController(ContentService content, NotificationService notifications) {
        this.content = content; this.notifications = notifications;
    }

    @GetMapping
    public List<Map<String, Object>> items() { return content.items(); }

    @GetMapping("/{id}/versions")
    public List<ContentService.VersionInfo> versions(@PathVariable String id) { return content.versions(id); }

    @GetMapping("/{id}/versions/{version}")
    @Operation(summary = "Documento de autoria completo (com gabaritos)")
    public JsonNode document(@PathVariable String id, @PathVariable int version) { return content.document(id, version); }

    @PostMapping("/import")
    @Operation(summary = "Importa curso, diagnóstico ou trilhas como rascunho (idempotente para o mesmo conteúdo)")
    public ContentService.ImportResult importDraft(@RequestBody JsonNode doc) {
        return content.importDraft(doc, "admin", CurrentUser.require().id());
    }

    @PostMapping("/{id}/versions/{version}/validate")
    @Operation(summary = "Valida formato, IDs, referências, traduções, respostas e casos de teste")
    public ContentService.VersionInfo validate(@PathVariable String id, @PathVariable int version) { return content.validate(id, version); }

    @GetMapping("/{id}/versions/{version}/preview")
    @Operation(summary = "Prévia: estrutura e aulas exatamente como o estudante verá (sem gabarito)")
    public JsonNode preview(@PathVariable String id, @PathVariable int version) {
        JsonNode doc = content.document(id, version);
        if (!doc.has("modules")) return doc;
        CourseIndex idx = new CourseIndex(doc);
        ObjectNode out = Json.object();
        out.put("id", idx.id());
        out.put("version", idx.version());
        out.set("title", doc.get("title"));
        ArrayNode lessons = out.putArray("lessons");
        idx.lessons().forEach(l -> lessons.add(StudentViews.lesson(l)));
        return out;
    }

    @PostMapping("/{id}/versions/{version}/publish")
    @RequireRole(Role.ADMIN)
    @Operation(summary = "Publica a versão validada (sem rebuild). A anterior fica imutável para corrigir eventos antigos.")
    public ContentService.VersionInfo publish(@PathVariable String id, @PathVariable int version) {
        ContentService.VersionInfo v = content.publish(id, version, CurrentUser.require().id());
        notifications.announceContent(id, version);
        return v;
    }

    @PostMapping("/{id}/archive")
    @RequireRole(Role.ADMIN)
    @Operation(summary = "Arquiva o curso: sai do catálogo, histórico e progresso preservados")
    public ResponseEntity<Void> archive(@PathVariable String id) {
        content.archive(id, CurrentUser.require().id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/unarchive")
    @RequireRole(Role.ADMIN)
    public ResponseEntity<Void> unarchive(@PathVariable String id) {
        content.unarchive(id, CurrentUser.require().id());
        return ResponseEntity.noContent().build();
    }
}
