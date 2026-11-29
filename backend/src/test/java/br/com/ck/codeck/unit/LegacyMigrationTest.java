package br.com.ck.codeck.unit;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.assertj.core.api.Assertions.assertThat;

/** O banco do protótipo (lesson_progress com learner_id, lesson_id, completed) é evoluído sem perder registros. */
class LegacyMigrationTest {
    @Test
    void preservaProgressoExistente() throws Exception {
        String url = "jdbc:h2:mem:legacy;MODE=MySQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1";
        try (Connection c = DriverManager.getConnection(url, "sa", ""); Statement st = c.createStatement()) {
            st.execute("CREATE TABLE lesson_progress (learner_id VARCHAR(64) NOT NULL, lesson_id VARCHAR(128) NOT NULL, completed BOOLEAN NOT NULL, attempts INT, PRIMARY KEY (learner_id, lesson_id))");
            st.execute("INSERT INTO lesson_progress VALUES ('cookie-123', 'html-estrutura', TRUE, 3), ('cookie-456', 'html-estrutura', FALSE, 1)");
        }
        Flyway fw = Flyway.configure().dataSource(url, "sa", "").locations("classpath:db/migration").baselineOnMigrate(true).baselineVersion("0").load();
        fw.migrate();
        fw.migrate(); // repetível
        try (Connection c = DriverManager.getConnection(url, "sa", ""); Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("SELECT learner_id, status, completed, completed_via, attempts FROM lesson_progress ORDER BY learner_id")) {
            assertThat(rs.next()).isTrue();
            assertThat(rs.getString("learner_id")).isEqualTo("cookie-123");
            assertThat(rs.getString("status")).isEqualTo("COMPLETED");
            assertThat(rs.getString("completed_via")).isEqualTo("legacy");
            assertThat(rs.getInt("attempts")).isEqualTo(3);
            assertThat(rs.next()).isTrue();
            assertThat(rs.getString("status")).isEqualTo("IN_PROGRESS");
            assertThat(rs.next()).isFalse();
        }
    }
}
