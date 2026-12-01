package br.com.ck.codeck.unit;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A estrutura criada pela migração de dados (migration/neon-postgres/01_estrutura_postgres.sql) precisa ser a mesma das
 * migrações PostgreSQL do app (db/postgresql V1 e V3). Se divergirem, o Flyway marcaria como versão 3 um banco diferente.
 */
class PostgresSchemaParityTest {

    private static List<String> ddl(String sql) {
        List<String> out = new ArrayList<>();
        for (String st : sql.replaceAll("(?m)--.*$", "").split(";")) {
            String s = st.replaceAll("\\s+", " ").trim();
            if (s.startsWith("CREATE ")) out.add(s);
        }
        return out;
    }

    @Test
    void estruturaDaMigracaoDeDadosIgualAsMigracoesDoApp() throws Exception {
        Path res = Path.of("src/main/resources/db/postgresql");
        String app = Files.readString(res.resolve("V1__base.sql")) + ";" + Files.readString(res.resolve("V3__demo_commerce.sql"));
        String dados = Files.readString(Path.of("../migration/neon-postgres/01_estrutura_postgres.sql"));
        assertThat(ddl(dados)).isNotEmpty().containsExactlyElementsOf(ddl(app));
    }

    @Test
    void mesmasTabelasDoMysql() throws Exception {
        Path mysql = Path.of("src/main/resources/db/migration");
        String my = Files.readString(mysql.resolve("V1__base.sql")) + ";" + Files.readString(mysql.resolve("V3__demo_commerce.sql"));
        String pg = Files.readString(Path.of("src/main/resources/db/postgresql/V1__base.sql")) + ";"
                + Files.readString(Path.of("src/main/resources/db/postgresql/V3__demo_commerce.sql"));
        assertThat(tables(pg)).containsExactlyInAnyOrderElementsOf(tables(my));
    }

    private static List<String> tables(String sql) {
        return ddl(sql).stream().filter(s -> s.startsWith("CREATE TABLE"))
                .map(s -> Arrays.stream(s.split(" ")).filter(w -> !List.of("CREATE", "TABLE", "IF", "NOT", "EXISTS").contains(w)).findFirst().orElseThrow())
                .toList();
    }
}
