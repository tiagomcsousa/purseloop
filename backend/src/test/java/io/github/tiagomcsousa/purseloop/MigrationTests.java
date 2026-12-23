package io.github.tiagomcsousa.purseloop;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

/** Local PostgreSQL accepts all of this, but Aurora DSQL does not (docs/aws-constraints.md). */
class MigrationTests {

    private static final Pattern INDEX_WITHOUT_ASYNC = pattern("^create (unique )?index (?!\\$\\{indexasync} )");
    private static final Pattern MORE_THAN_NAME_AND_TYPE =
            pattern("^alter table .* add (column )?.*\\b(not null|default|unique|primary key|references|check)\\b");
    private static final Pattern NOT_NULL_LATER = pattern("^alter table .* set not null");
    private static final Pattern NOT_AVAILABLE = pattern(
            "^create .*\\b(trigger|sequence|temp|temporary)\\b|\\b(small|big)?serial\\b|\\bgenerated\\b.*\\bidentity\\b");

    @Test
    void everyMigrationCanRunOnAuroraDsql() throws IOException {
        var migrations = new PathMatchingResourcePatternResolver().getResources("classpath:db/migration/*.sql");

        assertThat(migrations).isNotEmpty();
        for (var migration : migrations) {
            assertThat(problemsOf(migration.getContentAsString(StandardCharsets.UTF_8)))
                    .as(migration.getFilename())
                    .isEmpty();
        }
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "CREATE TABLE a (id uuid PRIMARY KEY); CREATE TABLE b (id uuid PRIMARY KEY);",
                "ALTER TABLE a ADD COLUMN b uuid; UPDATE a SET b = id;",
                "CREATE INDEX a_b_idx ON a (b);",
                "CREATE UNIQUE INDEX a_b_idx ON a (b);",
                "ALTER TABLE a ADD COLUMN b varchar(20) NOT NULL;",
                "ALTER TABLE a ADD COLUMN b varchar(20)\n    DEFAULT 'x';",
                "ALTER TABLE a ALTER COLUMN b SET NOT NULL;",
                "CREATE TRIGGER a BEFORE INSERT ON b EXECUTE FUNCTION c();",
                "CREATE SEQUENCE a;",
                "CREATE TEMPORARY TABLE a (id uuid);",
                "CREATE TABLE a (id bigserial PRIMARY KEY);",
                "-- only a comment"
            })
    void findsWhatAuroraDsqlRejects(String sql) {
        assertThat(problemsOf(sql)).isNotEmpty();
    }

    private static List<String> problemsOf(String sql) {
        var statements = Arrays.stream(sql.replaceAll("--.*", "").split(";"))
                .map(statement -> statement.replaceAll("\\s+", " ").strip())
                .filter(statement -> !statement.isEmpty())
                .toList();
        var problems = new ArrayList<String>();
        if (statements.size() != 1) problems.add("needs exactly one statement");
        for (var statement : statements) {
            if (INDEX_WITHOUT_ASYNC.matcher(statement).find()) problems.add("an index needs ${indexAsync}");
            if (MORE_THAN_NAME_AND_TYPE.matcher(statement).find())
                problems.add("a new column can only have a name and a type");
            if (NOT_NULL_LATER.matcher(statement).find()) problems.add("an existing column cannot become NOT NULL");
            if (NOT_AVAILABLE.matcher(statement).find())
                problems.add("triggers, sequences and temporary tables are not available");
        }
        return problems;
    }

    private static Pattern pattern(String regex) {
        return Pattern.compile(regex, Pattern.CASE_INSENSITIVE);
    }
}
