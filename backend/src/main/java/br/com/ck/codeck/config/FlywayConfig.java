package br.com.ck.codeck.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.flyway.FlywayConfigurationCustomizer;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

@Configuration
public class FlywayConfig {
    private static final Logger log = LoggerFactory.getLogger(FlywayConfig.class);
    static final String POSTGRES_LOCATION = "classpath:db/postgresql";
    static final String POSTGRES_LOADED_BASELINE = "3";

    @Bean
    public FlywayConfigurationCustomizer vendorMigrations(DataSource dataSource) {
        return cfg -> {
            try (Connection c = dataSource.getConnection()) {
                if (!isPostgres(c)) return;
                cfg.locations(POSTGRES_LOCATION);
                if (!hasTable(c, "flyway_schema_history") && hasTable(c, "users") && hasTable(c, "lesson_progress") && hasTable(c, "demo_products")) {
                    cfg.baselineOnMigrate(true).baselineVersion(POSTGRES_LOADED_BASELINE);
                    log.info("PostgreSQL já carregado sem histórico de migrações: linha de base na versão {}", POSTGRES_LOADED_BASELINE);
                }
            } catch (Exception e) {
                throw new IllegalStateException("Falha ao identificar o banco para as migrações", e);
            }
        };
    }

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

    static boolean isPostgres(Connection c) throws Exception {
        return "PostgreSQL".equalsIgnoreCase(c.getMetaData().getDatabaseProductName());
    }

    private static boolean hasTable(Connection c, String name) throws Exception {
        String schema = isPostgres(c) ? c.getSchema() : null;
        try (ResultSet rs = c.getMetaData().getTables(c.getCatalog(), schema, name, new String[]{"TABLE"})) {
            return rs.next();
        }
    }
}
