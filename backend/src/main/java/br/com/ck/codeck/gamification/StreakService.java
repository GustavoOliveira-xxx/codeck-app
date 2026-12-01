package br.com.ck.codeck.gamification;

import br.com.ck.codeck.common.Savepoints;
import br.com.ck.codeck.common.Times;
import br.com.ck.codeck.config.CodeckProperties;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.NavigableSet;
import java.util.TreeSet;

/**
 * Ofensiva por dias de atividade educacional no fuso da conta.
 *
 * <p>O estado é recalculado por replay determinístico do conjunto de dias estudados. Assim, um evento offline
 * que chega atrasado (inclusive depois de uma proteção ter sido consumida) produz sempre o mesmo resultado:
 * o dia passa a contar como estudado e a proteção daquele dia volta ao saldo. A ordem de chegada não importa
 * e reprocessar é idempotente.</p>
 *
 * <p>Regras (configuráveis): saldo inicial e máximo de proteções = 2; uma proteção é consumida automaticamente
 * por dia sem estudo enquanto há sequência ativa; após 7 dias estudados com saldo abaixo do máximo, repõe uma.
 * Dia protegido mantém a sequência, mas não conta como dia estudado. O dia de hoje sem estudo ainda não quebra a sequência.</p>
 */
@Service
public class StreakService {
    private final JdbcClient db;
    private final Savepoints savepoints;
    private final Clock clock;
    private final CodeckProperties.Streak cfg;

    public StreakService(JdbcClient db, Clock clock, CodeckProperties props, Savepoints savepoints) {
        this.savepoints = savepoints;
        this.db = db; this.clock = clock; this.cfg = props.streak();
    }

    public record Streak(int current, int best, int freezes, boolean studiedToday, List<LocalDate> protectedDays, LocalDate today, List<LocalDate> recentDays) {
        public Streak(int current, int best, int freezes, boolean studiedToday, List<LocalDate> protectedDays, LocalDate today) {
            this(current, best, freezes, studiedToday, protectedDays, today, List.of());
        }
        /** Mesma ofensiva com os dias estudados das últimas 5 semanas (para o histórico na tela Aprender). */
        public Streak withRecent(NavigableSet<LocalDate> studied) {
            return new Streak(current, best, freezes, studiedToday, protectedDays, today, List.copyOf(studied.subSet(today.minusDays(41), true, today, true)));
        }
    }

    /** Registra o dia da atividade (no fuso da conta). Retorna true se o dia era novo. */
    public boolean recordActivity(String learnerId, Instant occurredAt, ZoneId zone) {
        LocalDate day = occurredAt.atZone(zone).toLocalDate();
        Integer exists = db.sql("SELECT COUNT(*) FROM activity_days WHERE learner_id = ? AND activity_day = ?").params(learnerId, day).query(Integer.class).single();
        if (exists > 0) return false;
        try {
            savepoints.isolate(() -> db.sql("INSERT INTO activity_days (learner_id, activity_day, first_event_at) VALUES (?, ?, ?)").params(learnerId, day, Times.ts(occurredAt)).update());
            return true;
        } catch (DuplicateKeyException e) {
            return false;
        }
    }

    public Streak get(String learnerId, ZoneId zone) {
        List<LocalDate> days = db.sql("SELECT activity_day FROM activity_days WHERE learner_id = ? ORDER BY activity_day")
                .param(learnerId).query((rs, i) -> rs.getDate(1).toLocalDate()).list();
        TreeSet<LocalDate> set = new TreeSet<>(days);
        return compute(set, LocalDate.ofInstant(clock.instant(), zone), cfg).withRecent(set);
    }

    public static Streak compute(NavigableSet<LocalDate> studied, LocalDate today, CodeckProperties.Streak cfg) {
        int balance = cfg.initialFreezes();
        if (studied.isEmpty()) return new Streak(0, 0, balance, false, List.of(), today);
        int streak = 0, best = 0, sinceRefill = 0;
        List<LocalDate> protectedDays = new ArrayList<>();
        LocalDate end = studied.last().isAfter(today) ? studied.last() : today;
        for (LocalDate d = studied.first(); !d.isAfter(end); d = d.plusDays(1)) {
            if (studied.contains(d)) {
                streak++;
                best = Math.max(best, streak);
                if (balance < cfg.maxFreezes()) {
                    sinceRefill++;
                    if (sinceRefill >= cfg.refillAfterDays()) { balance++; sinceRefill = 0; }
                } else {
                    sinceRefill = 0;
                }
            } else if (d.isBefore(today)) {
                if (streak > 0 && balance > 0) {
                    balance--;
                    protectedDays.add(d);
                } else {
                    streak = 0;
                }
            }
        }
        List<LocalDate> recentProtected = protectedDays.stream().filter(p -> !p.isBefore(today.minusDays(30))).toList();
        return new Streak(streak, best, balance, studied.contains(today), recentProtected, today);
    }
}
