package io.github.tiagomcsousa.purseloop.shared;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.tiagomcsousa.purseloop.TestcontainersConfiguration;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class RetryingTransactionsTests {

    @Autowired
    RetryingTransactions transactions;

    @Autowired
    PlatformTransactionManager transactionManager;

    @Autowired
    JdbcClient jdbc;

    private final UUID row = UUID.randomUUID();
    private final AtomicInteger attempts = new AtomicInteger();

    @BeforeEach
    void insertRow() {
        insert(row);
    }

    @Test
    void runsTheWholeTransactionAgainAfterAConflict() {
        transactions.execute(() -> {
            var type = readType();
            if (attempts.incrementAndGet() == 1) {
                inAnotherTransaction(() -> writeType("other"));
            }
            return writeType(type + "+mine");
        });

        assertThat(attempts).hasValue(2);
        assertThat(readType()).isEqualTo("other+mine");
    }

    @Test
    void givesUpWhenEveryAttemptConflicts() {
        assertThatThrownBy(() -> transactions.execute(() -> {
                    readType();
                    int attempt = attempts.incrementAndGet();
                    inAnotherTransaction(() -> writeType("other" + attempt));
                    return writeType("mine");
                }))
                .hasStackTraceContaining("could not serialize access");

        assertThat(attempts).hasValue(5);
    }

    @Test
    void retriesADuplicateOnlyForFindOrCreate() {
        assertThatThrownBy(() -> transactions.execute(() -> {
                    attempts.incrementAndGet();
                    return insert(row);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(attempts).hasValue(1);

        var result = transactions.executeFindOrCreate(() -> attempts.incrementAndGet() == 2 ? insert(row) : 0);
        assertThat(result).isZero();
        assertThat(attempts).hasValue(3);
    }

    @Test
    void databaseErrorsDoNotContainRowValues() {
        assertThatThrownBy(() -> insert(row))
                .satisfies(error -> assertThat(error)
                        .rootCause()
                        .hasMessageContaining("duplicate key")
                        .hasMessageNotContaining(row.toString()));
    }

    @Test
    void refusesToRunInsideAnotherTransaction() {
        var outer = new TransactionTemplate(transactionManager);

        assertThatThrownBy(() -> outer.execute(status -> transactions.execute(() -> 1)))
                .isInstanceOf(IllegalStateException.class);
    }

    private void inAnotherTransaction(Runnable work) {
        var template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        template.executeWithoutResult(status -> work.run());
    }

    private int insert(UUID id) {
        return jdbc.sql("insert into space (id, type, created_at) values (:id, 'PERSONAL', now())")
                .param("id", id)
                .update();
    }

    private String readType() {
        return jdbc.sql("select type from space where id = :id")
                .param("id", row)
                .query(String.class)
                .single();
    }

    private int writeType(String type) {
        return jdbc.sql("update space set type = :type where id = :id")
                .param("type", type)
                .param("id", row)
                .update();
    }
}
