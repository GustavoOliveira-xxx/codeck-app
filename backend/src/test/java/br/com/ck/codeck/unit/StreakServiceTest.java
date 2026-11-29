package br.com.ck.codeck.unit;

import br.com.ck.codeck.config.CodeckProperties;
import br.com.ck.codeck.gamification.StreakService;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.TreeSet;

import static org.assertj.core.api.Assertions.assertThat;

class StreakServiceTest {
    static final CodeckProperties.Streak CFG = new CodeckProperties.Streak(2, 2, 7);
    static final LocalDate D = LocalDate.of(2026, 11, 1);

    static StreakService.Streak run(LocalDate today, LocalDate... days) {
        return StreakService.compute(new TreeSet<>(java.util.List.of(days)), today, CFG);
    }

    @Test
    void diasSeguidosContamEHojeSemEstudoNaoQuebra() {
        var s = run(D.plusDays(2), D, D.plusDays(1));
        assertThat(s.current()).isEqualTo(2);
        assertThat(s.studiedToday()).isFalse();
        assertThat(run(D.plusDays(2), D, D.plusDays(1), D.plusDays(2)).current()).isEqualTo(3);
    }

    @Test
    void protecaoConsumidaPorAusenciaMantemSequenciaSemContarDia() {
        var s = run(D.plusDays(3), D, D.plusDays(1), D.plusDays(3));
        assertThat(s.current()).isEqualTo(3);
        assertThat(s.freezes()).isEqualTo(1);
        assertThat(s.protectedDays()).containsExactly(D.plusDays(2));
    }

    @Test
    void semProtecoesASequenciaZera() {
        var s = run(D.plusDays(5), D, D.plusDays(4), D.plusDays(5));
        assertThat(s.current()).isEqualTo(2);
        assertThat(s.best()).isEqualTo(2);
        assertThat(s.freezes()).isZero();
    }

    @Test
    void reposicaoAposSeteDiasDeEstudoAteOLimite() {
        TreeSet<LocalDate> days = new TreeSet<>();
        days.add(D);
        // dia D+1 ausente consome 1 proteção; depois 7 dias estudados repõem 1.
        for (int i = 2; i <= 8; i++) days.add(D.plusDays(i));
        var s = StreakService.compute(days, D.plusDays(8), CFG);
        assertThat(s.freezes()).isEqualTo(2);
        assertThat(s.current()).isEqualTo(8);
    }

    @Test
    void eventoOfflineAtrasadoDevolveAProtecaoEResultadoIndependeDaOrdem() {
        var before = run(D.plusDays(3), D, D.plusDays(1), D.plusDays(3));
        assertThat(before.freezes()).isEqualTo(1);
        var after = run(D.plusDays(3), D.plusDays(3), D.plusDays(2), D, D.plusDays(1));
        assertThat(after.freezes()).isEqualTo(2);
        assertThat(after.current()).isEqualTo(4);
        assertThat(after.protectedDays()).isEmpty();
        assertThat(run(D.plusDays(3), D, D.plusDays(1), D.plusDays(2), D.plusDays(3))).isEqualTo(after);
    }

    @Test
    void meiaNoiteEFusoDaContaDefinemODia() {
        // 02:30 UTC do dia 2 ainda é 23:30 do dia 1 em São Paulo (UTC-3).
        Instant t = Instant.parse("2026-11-02T02:30:00Z");
        assertThat(t.atZone(ZoneId.of("America/Sao_Paulo")).toLocalDate()).isEqualTo(LocalDate.of(2026, 11, 1));
        assertThat(t.atZone(ZoneId.of("Asia/Tokyo")).toLocalDate()).isEqualTo(LocalDate.of(2026, 11, 2));
    }
}
