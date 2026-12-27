package io.github.tiagomcsousa.purseloop.shared;

import java.sql.SQLException;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Aurora DSQL fails conflicting transactions at commit instead of making them wait (ADR-0013). Work may run several
 * times, so it must not have effects outside the database.
 */
@Component
public class RetryingTransactions {

    private static final String SERIALIZATION_FAILURE = "40001";
    // Only on PostgreSQL: Aurora DSQL has no locks to wait for.
    private static final String DEADLOCK = "40P01";
    private static final String UNIQUE_VIOLATION = "23505";

    private static final int MAX_ATTEMPTS = 5;
    private static final long BASE_DELAY_MILLIS = 20;

    private final TransactionTemplate transaction;

    RetryingTransactions(PlatformTransactionManager transactionManager) {
        this.transaction = new TransactionTemplate(transactionManager);
    }

    public <T> T execute(Supplier<T> work) {
        return run(work, Set.of(SERIALIZATION_FAILURE, DEADLOCK));
    }

    public <T> T executeFindOrCreate(Supplier<T> work) {
        return run(work, Set.of(SERIALIZATION_FAILURE, DEADLOCK, UNIQUE_VIOLATION));
    }

    private <T> T run(Supplier<T> work, Set<String> retryableStates) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            // The conflict would only appear when the outer transaction commits, out of reach of this retry.
            throw new IllegalStateException("A retrying transaction cannot run inside another transaction");
        }
        for (int attempt = 1; ; attempt++) {
            try {
                return transaction.execute(status -> work.get());
            } catch (RuntimeException exception) {
                if (attempt == MAX_ATTEMPTS || !hasSqlState(exception, retryableStates)) {
                    throw exception;
                }
                pauseAfter(attempt, exception);
            }
        }
    }

    private static boolean hasSqlState(Throwable exception, Set<String> states) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && sql.getSQLState() != null && states.contains(sql.getSQLState())) {
                return true;
            }
        }
        return false;
    }

    private static void pauseAfter(int attempt, RuntimeException failure) {
        long maxDelay = BASE_DELAY_MILLIS << attempt;
        try {
            Thread.sleep(ThreadLocalRandom.current().nextLong(1, maxDelay + 1));
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw failure;
        }
    }
}
