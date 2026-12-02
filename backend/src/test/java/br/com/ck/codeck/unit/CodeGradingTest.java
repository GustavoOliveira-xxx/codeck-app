package br.com.ck.codeck.unit;

import br.com.ck.codeck.common.Json;
import br.com.ck.codeck.executor.ExecutorClient;
import br.com.ck.codeck.executor.ExecutorClient.BatchResult;
import br.com.ck.codeck.executor.ExecutorClient.ExecResult;
import br.com.ck.codeck.study.AiCodeReviewer;
import br.com.ck.codeck.study.Grader;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CodeGradingTest {
    static final JsonNode EX = Json.read("""
            {"id":"x","type":"code","language":"python","tests":[{"stdin":"1","expected":"2"},{"stdin":"5","expected":"10"}]}
            """);
    static final JsonNode ANSWER = Json.MAPPER.getNodeFactory().textNode("print(int(input()) * 2)");

    static Grader grader(BatchResult batch) {
        ExecutorClient executor = mock(ExecutorClient.class);
        when(executor.runBatch(eq("python"), any(), anyList(), any())).thenReturn(batch);
        return new Grader(executor, new AiCodeReviewer("", "http://127.0.0.1:1", "x"));
    }

    static ExecResult ok(String out) { return new ExecResult("OK", out, "", 0, 10); }

    @Test
    void todosOsTestesPassamNumaUnicaExecucao() {
        Grader.Grade g = grader(new BatchResult(null, List.of(ok("2\n"), ok("10\n")))).grade(EX, ANSWER);
        assertThat(g.correct()).isTrue();
        assertThat(g.status()).isEqualTo("GRADED");
        assertThat(g.tests()).hasSize(2);
    }

    @Test
    void saidaErradaNoTesteOcultoNaoMostraEntradaNemEsperado() {
        Grader.Grade g = grader(new BatchResult(null, List.of(ok("2\n"), ok("9\n")))).grade(EX, ANSWER);
        assertThat(g.correct()).isFalse();
        assertThat(g.status()).isEqualTo("WRONG_OUTPUT");
        assertThat(g.tests().get(1).hidden()).isTrue();
        assertThat(g.tests().get(1).expected()).isNull();
    }

    @Test
    void erroDeCompilacaoVoltaComAMensagem() {
        Grader.Grade g = grader(new BatchResult(new ExecResult("COMPILE_ERROR", "", "SyntaxError", 101, 5), List.of())).grade(EX, ANSWER);
        assertThat(g.status()).isEqualTo("COMPILE_ERROR");
        assertThat(g.stderr()).contains("SyntaxError");
    }

    @Test
    void execucaoInterrompidaContaComoErro() {
        Grader.Grade g = grader(new BatchResult(null, List.of(new ExecResult("TIMEOUT", "", "Tempo limite", 137, 5000)))).grade(EX, ANSWER);
        assertThat(g.correct()).isFalse();
        assertThat(g.status()).isEqualTo("TIMEOUT");
    }

    @Test
    void executorIndisponivelOfereceAlternativa() {
        Grader.Grade g = grader(new BatchResult(ExecResult.unavailable(), List.of())).grade(EX, ANSWER);
        assertThat(g.status()).isEqualTo("EXEC_UNAVAILABLE");
    }

    static Grader ai(AiCodeReviewer.Review review) {
        AiCodeReviewer reviewer = mock(AiCodeReviewer.class);
        when(reviewer.enabled()).thenReturn(true);
        when(reviewer.review(eq("python"), any(), any(), anyList(), any())).thenReturn(review);
        return new Grader(mock(ExecutorClient.class), reviewer);
    }

    @Test
    void iaAceitaSolucaoDiferenteQueProduzASaidaCerta() {
        Grader.Grade g = ai(new AiCodeReviewer.Review(true, "", List.of("2\n", "10"), "Funciona.", "It works.")).grade(EX, ANSWER);
        assertThat(g.correct()).isTrue();
        assertThat(g.reviewer()).isEqualTo("ai");
        assertThat(g.feedback().path("pt-BR").asText()).isEqualTo("Funciona.");
        assertThat(Grader.toJson(g).path("reviewer").asText()).isEqualTo("ai");
    }

    @Test
    void iaReprovaQuandoASaidaPrevistaNaoConfere() {
        Grader.Grade g = ai(new AiCodeReviewer.Review(true, "", List.of("2", "9"), "Quase.", "Almost.")).grade(EX, ANSWER);
        assertThat(g.correct()).isFalse();
        assertThat(g.status()).isEqualTo("WRONG_OUTPUT");
        assertThat(g.tests().get(1).expected()).isNull();
    }

    @Test
    void iaApontaErroDeCompilacao() {
        Grader.Grade g = ai(new AiCodeReviewer.Review(false, "falta ponto e vírgula", List.of(), "Não compila.", "Does not compile.")).grade(EX, ANSWER);
        assertThat(g.status()).isEqualTo("COMPILE_ERROR");
        assertThat(g.stderr()).contains("ponto e vírgula");
    }

    @Test
    void iaIndisponivelOfereceAlternativa() {
        assertThat(ai(null).grade(EX, ANSWER).status()).isEqualTo("EXEC_UNAVAILABLE");
    }
}
