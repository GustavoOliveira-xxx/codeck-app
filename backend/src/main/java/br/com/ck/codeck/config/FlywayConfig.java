package br.com.ck.codeck.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

/**
 * Compatibilidade com TiDB: a baseline do Flyway no MySQL usa CREATE TABLE ... SELECT, que o TiDB não implementa.
 * Quando o schema já tem tabelas (banco do protótipo) e ainda não há histórico, criamos a tabela de histórico com
 * DDL simples; o Flyway então aplica V1 (CREATE TABLE IF NOT EXISTS, preserva lesson_progress) e as seguintes.
 */
@Configuration
public class FlywayConfig {
    private static final Logger log = LoggerFactory.getLogger(FlywayConfig.class);

    @Bean
    public FlywayMigrationStrategy flywayMigrationStrategy(DataSource dataSource) {
        return flyway -> {
            try (Connection c = dataSource.getConnection()) {
                if ("MySQL".equalsIgnoreCase(c.getMetaData().getDatabaseProductName()) && !hasTable(c, "flyway_schema_history") && hasTable(c, "lesson_progress")) {
                    try (Statement st = c.createStatement()) {
                        st.execute("""
                                CREATE TABLE flyway_schema_history (
                                  installed_rank INT NOT NULL, version VARCHAR(50), description VARCHAR(200) NOT NULL, type VARCHAR(20) NOT NULL,
                                  script VARCHAR(1000) NOT NULL, checksum INT, installed_by VARCHAR(100) NOT NULL,
                                  installed_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, execution_time INT NOT NULL, success BOOL NOT NULL,
                                  CONSTRAINT flyway_schema_history_pk PRIMARY KEY (installed_rank))""");
                        st.execute("CREATE INDEX flyway_schema_history_s_idx ON flyway_schema_history (success)");
                    }
                    log.info("Banco existente sem histórico de migrações: histórico criado para adoção incremental (compatível com TiDB)");
                }
            } catch (Exception e) {
                throw new IllegalStateException("Falha ao preparar o histórico de migrações", e);
            }
            flyway.migrate();
        };
    }

    private static boolean hasTable(Connection c, String name) throws Exception {
        try (ResultSet rs = c.getMetaData().getTables(c.getCatalog(), null, name, new String[]{"TABLE"})) {
            return rs.next();
        }
    }
}
