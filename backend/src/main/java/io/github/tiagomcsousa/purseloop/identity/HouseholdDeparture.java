package io.github.tiagomcsousa.purseloop.identity;

import java.util.UUID;

/** For modules that keep something for the members of a household (ADR-0019). */
public interface HouseholdDeparture {

    /**
     * Runs before a member leaves or is removed, in the same transaction, and may run again after a conflict. An
     * exception keeps them in the household.
     */
    void beforeDeparture(UUID spaceId, UUID userId);

    /**
     * Deletes what a closed household no longer needs, and returns whether there is more. In batches, because Aurora
     * DSQL limits the rows of a transaction. The first one is in the transaction that closes the household.
     */
    boolean deleteBatchAfterClosing(UUID spaceId);
}
