package br.com.ck.codeck.common;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

public final class Times {
    private Times() {}

    public static Timestamp ts(Instant i) { return i == null ? null : Timestamp.from(i.truncatedTo(ChronoUnit.MILLIS)); }

    public static Instant instant(Timestamp t) { return t == null ? null : t.toInstant(); }

    /** Converte o valor bruto de uma coluna DATETIME (Timestamp no H2, LocalDateTime no driver MySQL/TiDB) em Instant UTC. */
    public static Instant toInstant(Object v) {
        if (v == null) return null;
        if (v instanceof Timestamp t) return t.toInstant();
        if (v instanceof java.time.LocalDateTime l) return l.toInstant(java.time.ZoneOffset.UTC);
        if (v instanceof java.time.OffsetDateTime o) return o.toInstant();
        if (v instanceof Instant i) return i;
        if (v instanceof java.util.Date d) return d.toInstant();
        throw new IllegalArgumentException("Tipo de data não suportado: " + v.getClass());
    }

    public static ZoneId zone(String tz) {
        try {
            return tz == null || tz.isBlank() ? ZoneId.of("America/Sao_Paulo") : ZoneId.of(tz);
        } catch (Exception e) {
            return ZoneId.of("America/Sao_Paulo");
        }
    }

    public static boolean validZone(String tz) {
        try { ZoneId.of(tz); return true; } catch (Exception e) { return false; }
    }
}
