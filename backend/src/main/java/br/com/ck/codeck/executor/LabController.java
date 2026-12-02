package br.com.ck.codeck.executor;

import br.com.ck.codeck.common.RateLimiter;
import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.identity.CurrentUser;
import br.com.ck.codeck.identity.RequireRole;
import br.com.ck.codeck.study.AiCodeReviewer;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/lab")
@RequireRole
@Tag(name = "Laboratório", description = "Execução isolada com limites de tempo, CPU, memória, saída e entrada")
public class LabController {
    private static final Set<String> LANGS = Set.of("java", "c", "cpp", "csharp", "python", "javascript", "typescript", "sql");
    private final ExecutorClient executor;
    private final RateLimiter limiter;
    private final CodeckProperties props;
    private final AiCodeReviewer ai;

    public LabController(ExecutorClient executor, RateLimiter limiter, CodeckProperties props, AiCodeReviewer ai) {
        this.executor = executor; this.limiter = limiter; this.props = props; this.ai = ai;
    }

    public record RunRequest(String language, String source, String stdin, String setup) {}

    @GetMapping("/status")
    @Operation(summary = "Disponibilidade e limites do executor por linguagem")
    public JsonNode status() { return executor.capabilities(); }

    @PostMapping("/run")
    @Operation(summary = "Executa código no executor isolado (rede bloqueada, sem credenciais, limites por execução)")
    public ExecutorClient.ExecResult run(@RequestBody RunRequest r) {
        if (r.language() == null || !LANGS.contains(r.language())) return new ExecutorClient.ExecResult("REJECTED", "", "Linguagem não suportada", null, 0);
        limiter.check("exec:" + CurrentUser.require().learnerId(), props.executor().ratePerMinute(), 60);
        ExecutorClient.ExecResult result = executor.run(r.language(), r.source(), r.stdin(), r.setup());
        if (!"UNAVAILABLE".equals(result.status()) || !ai.enabled()) return result;
        long start = System.currentTimeMillis();
        AiCodeReviewer.Review review = ai.review(r.language(), null, r.source(), List.of(r.stdin() == null ? "" : r.stdin()), r.setup());
        long ms = System.currentTimeMillis() - start;
        if (review == null) return result;
        if (!review.compiles()) return new ExecutorClient.ExecResult("COMPILE_ERROR", "", review.compileError(), 101, ms);
        return new ExecutorClient.ExecResult("PREDICTED", review.outputs().get(0), "", 0, ms);
    }
}
