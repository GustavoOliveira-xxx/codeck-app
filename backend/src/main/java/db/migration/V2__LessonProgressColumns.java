package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.HashSet;
import java.util.Set;

/**
 * Evolui a tabela lesson_progress do protótipo sem recriá-la: adiciona apenas as colunas ausentes,
 * preservando a chave (learner_id, lesson_id) e os registros existentes. Idempotente.
 * Rollback: as colunas adicionadas podem ser removidas com ALTER TABLE ... DROP COLUMN sem perda dos dados originais.
 */
public class V2__LessonProgressColumns extends BaseJavaMigration {

    private static final Map<String, String> COLUMNS = new LinkedHashMap<>();
    static {
        COLUMNS.put("course_id", "VARCHAR(64) NULL");
        COLUMNS.put("status", "VARCHAR(16) NULL");
        COLUMNS.put("completed", "BOOLEAN NOT NULL DEFAULT FALSE");
        COLUMNS.put("completed_via", "VARCHAR(16) NULL");
        COLUMNS.put("course_version", "INT NULL");
        COLUMNS.put("score", "DOUBLE NULL");
        COLUMNS.put("attempt_count", "INT NOT NULL DEFAULT 0");
        COLUMNS.put("started_at", "DATETIME(3) NULL");
        COLUMNS.put("completed_at", "DATETIME(3) NULL");
        COLUMNS.put("updated_at", "DATETIME(3) NULL");
    }

    @Override
    public void migrate(Context context) throws Exception {
        Connection c = context.getConnection();
        Set<String> existing = existingColumns(c);
        try (Statement st = c.createStatement()) {
            for (var e : COLUMNS.entrySet()) {
                if (!existing.contains(e.getKey())) {
                    st.execute("ALTER TABLE lesson_progress ADD COLUMN " + e.getKey() + " " + e.getValue());
                }
            }
            // Registros do protótipo: deriva o status a partir de 'completed'.
            st.executeUpdate("UPDATE lesson_progress SET status = CASE WHEN completed THEN 'COMPLETED' ELSE 'IN_PROGRESS' END WHERE status IS NULL");
            st.executeUpdate("UPDATE lesson_progress SET completed_via = 'legacy' WHERE completed = TRUE AND completed_via IS NULL");
        }
    }

    private Set<String> existingColumns(Connection c) throws Exception {
        Set<String> cols = new HashSet<>();
        DatabaseMetaData md = c.getMetaData();
        for (String name : new String[]{"lesson_progress", "LESSON_PROGRESS"}) {
            try (ResultSet rs = md.getColumns(c.getCatalog(), null, name, null)) {
                while (rs.next()) cols.add(rs.getString("COLUMN_NAME").toLowerCase(Locale.ROOT));
            }
        }
        return cols;
    }
}
