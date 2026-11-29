package br.com.ck.codeck.study;

import br.com.ck.codeck.common.ApiException;
import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.content.ContentService;
import br.com.ck.codeck.content.CourseIndex;
import br.com.ck.codeck.content.StudentViews;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.identity.User;
import br.com.ck.codeck.progress.ProgressService;
import br.com.ck.codeck.progress.RecommendationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api")
@RequireRole
@Tag(name = "Estudo", description = "Prática (Treinar, Revisar, Debug), recomendação, diagnóstico e sincronização offline")
public class StudyController {
    private final AttemptService attempts;
    private final PracticeService practice;
    private final RecommendationService recommendations;
    private final DiagnosticService diagnostic;
    private final ContentService content;
    private final ProgressService progress;

    public StudyController(AttemptService attempts, PracticeService practice, RecommendationService recommendations,
                           DiagnosticService diagnostic, ContentService content, ProgressService progress) {
        this.attempts = attempts; this.practice = practice; this.recommendations = recommendations;
        this.diagnostic = diagnostic; this.content = content; this.progress = progress;
    }

    public record PracticeRequest(String mode, String courseId, String competencyId, Integer minutes) {}
    public record PracticeAttempt(String clientEventId, String courseId, Integer courseVersion, String exerciseId, JsonNode answer,
                                  Integer hintsUsed, Integer durationMs, Instant occurredAt, String timezone, Boolean offline) {}
    public record CompleteRequest(String clientEventId, Instant occurredAt) {}
    public record DiagnosticAnswer(String questionId, JsonNode answer) {}

    @GetMapping("/recommendation")
    @Operation(summary = "Próxima atividade sugerida com motivo (determinística)")
    public JsonNode recommendation() { return recommendations.next(CurrentUser.require().learnerId()); }

    @PostMapping("/practice/sessions")
    @Operation(summary = "Cria sessão de prática: mode train|review|debug, minutes 3|5|10|15|0 (livre), courseId e competencyId opcionais")
    public JsonNode createPractice(@RequestBody PracticeRequest r) {
        return practice.create(CurrentUser.require().learnerId(), r.mode(), r.courseId(), r.competencyId(), r.minutes());
    }

    @PostMapping("/practice/sessions/{sessionId}/attempts")
    @Operation(summary = "Resposta dentro de uma sessão de prática (idempotente por clientEventId)")
    public JsonNode practiceAttempt(@PathVariable String sessionId, @RequestBody PracticeAttempt r) {
        String mode = practiceMode(sessionId);
        return attempts.submit(CurrentUser.require().learnerId(), new AttemptService.AttemptCommand(r.clientEventId(), r.courseId(), r.courseVersion(), null,
                r.exerciseId(), r.answer(), mode, sessionId, r.hintsUsed(), r.durationMs(), r.occurredAt(), r.timezone(), r.offline()));
    }

    @PostMapping("/practice/sessions/{sessionId}/complete")
    @Operation(summary = "Conclui a sessão; XP uma vez por sessão válida (>= 60% dos itens respondidos)")
    public JsonNode completePractice(@PathVariable String sessionId, @RequestBody(required = false) CompleteRequest r) {
        return practice.complete(CurrentUser.require().learnerId(), sessionId, r == null ? null : r.clientEventId(), r == null ? null : r.occurredAt());
    }

    private String practiceMode(String sessionId) {
        return practiceModeOf(CurrentUser.require().learnerId(), sessionId);
    }

    String practiceModeOf(String learnerId, String sessionId) {
        return attempts.resolveSessionMode(learnerId, sessionId).orElseThrow(() -> ApiException.notFound("Sessão"));
    }

    @GetMapping("/diagnostic")
    @Operation(summary = "Estado do diagnóstico geral (pulável e retomável) e próxima questão")
    public JsonNode diagnosticState() { return diagnostic.state(CurrentUser.require().id()); }

    @PostMapping("/diagnostic/start")
    public JsonNode diagnosticStart(@RequestParam(defaultValue = "false") boolean restart) { return diagnostic.start(CurrentUser.require().id(), restart); }

    @PostMapping("/diagnostic/skip")
    public JsonNode diagnosticSkip() { return diagnostic.skip(CurrentUser.require().id()); }

    @PostMapping("/diagnostic/answer")
    public JsonNode diagnosticAnswer(@RequestBody DiagnosticAnswer r) { return diagnostic.answer(CurrentUser.require().id(), r.questionId(), r.answer()); }

    /** Evento da fila offline. type: attempt | session_complete. */
    public record SyncEvent(String type, String clientEventId, String courseId, Integer courseVersion, String lessonId, String exerciseId,
                            JsonNode answer, String mode, String sessionId, Integer hintsUsed, Integer durationMs, Instant occurredAt, String timezone) {}
    public record SyncBatch(String accountId, List<SyncEvent> events) {}

    @PostMapping("/sync")
    @Operation(summary = "Sincroniza lote de eventos offline", description = """
            Processa cada evento com as regras e a versão de conteúdo em que foi gerado e devolve um resultado por evento
            ({clientEventId, ok, result | error}). Reenvios, ordem diferente e dois dispositivos convergem: tentativas,
            XP e dias de ofensiva não duplicam. accountId deve ser o id da conta da sessão (fila associada à conta certa).""")
    public JsonNode sync(@RequestBody SyncBatch batch) {
        User u = CurrentUser.require();
        if (batch.accountId() != null && !batch.accountId().equals(u.id())) {
            throw ApiException.forbidden();
        }
        if (batch.events() == null || batch.events().size() > 200) throw ApiException.badRequest("invalid_batch", "Envie de 1 a 200 eventos");
        ArrayNode results = Json.MAPPER.createArrayNode();
        // Ordena por horário do evento para aplicar regras na ordem em que aconteceram.
        List<SyncEvent> events = batch.events().stream().sorted(java.util.Comparator.comparing((SyncEvent e) -> e.occurredAt() == null ? Instant.EPOCH : e.occurredAt())).toList();
        for (SyncEvent e : events) {
            ObjectNode r = results.addObject();
            r.put("clientEventId", e.clientEventId());
            try {
                JsonNode out = switch (e.type() == null ? "" : e.type()) {
                    case "attempt" -> {
                        String mode = e.sessionId() != null && e.lessonId() == null ? practiceModeOf(u.learnerId(), e.sessionId()) : "lesson";
                        yield attempts.submit(u.learnerId(), new AttemptService.AttemptCommand(e.clientEventId(), e.courseId(), e.courseVersion(), e.lessonId(),
                                e.exerciseId(), e.answer(), mode, e.sessionId(), e.hintsUsed(), e.durationMs(), e.occurredAt(), e.timezone(), true));
                    }
                    case "session_complete" -> practice.complete(u.learnerId(), e.sessionId(), e.clientEventId(), e.occurredAt());
                    default -> throw ApiException.badRequest("invalid_type", "Tipo de evento desconhecido");
                };
                r.put("ok", true);
                r.set("result", out);
            } catch (ApiException ex) {
                r.put("ok", false);
                r.put("error", ex.code());
                r.put("retryable", ex.status().is5xxServerError() || ex.status().value() == 409 || ex.status().value() == 429);
            }
        }
        ObjectNode out = Json.object();
        out.set("results", results);
        return out;
    }

    @GetMapping("/offline/bundle")
    @Operation(summary = "Pacote para estudo offline: aulas em andamento, próxima aula e revisões previstas (cache seletivo)")
    public JsonNode offlineBundle() {
        User u = CurrentUser.require();
        String learner = u.learnerId();
        Set<String> lessonIds = new LinkedHashSet<>();
        progress.inProgressLessons(learner).stream().limit(3).forEach(r -> lessonIds.add((String) r.get("lesson_id")));
        JsonNode rec = recommendations.next(learner);
        if (rec.has("lessonId")) lessonIds.add(rec.get("lessonId").asText());
        ObjectNode out = Json.object();
        ArrayNode lessons = out.putArray("lessons");
        for (String id : lessonIds) {
            content.findPublishedLesson(id).ifPresent(ref -> {
                CourseIndex c = content.requireActiveCourse(ref.courseId());
                var st = progress.states(c, progress.forLearner(learner)).get(id);
                if (st != null && "locked".equals(st.state())) return;
                ObjectNode l = StudentViews.lesson(ref);
                l.put("courseVersion", c.version());
                l.set("courseTitle", c.doc().get("title"));
                lessons.add(l);
            });
        }
        out.set("review", practice.create(learner, "review", null, null, 10));
        out.put("accountId", u.id());
        out.put("generatedAt", Instant.now().toString());
        return out;
    }
}
