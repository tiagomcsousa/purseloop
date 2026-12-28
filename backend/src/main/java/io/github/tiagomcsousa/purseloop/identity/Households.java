package io.github.tiagomcsousa.purseloop.identity;

import java.util.List;
import java.util.UUID;

public interface Households {

    /** The current members in the order they joined, or nobody if the space is not a household. */
    List<UUID> memberIds(UUID spaceId);

    /**
     * The same, for a change that is only right while these are the members, or nobody and no change if the space is
     * not a household. Joins the running transaction and writes to the household, so that anyone leaving at the same
     * time conflicts with it. Refuses a user who has just left, whom {@link CurrentUser#spaceIds()} may still know.
     */
    List<UUID> memberIdsForChange(UUID spaceId, UUID userId);

    /** Refuses everyone but the household's owner, with the answer that identity gives for its own settings. */
    void requireOwner(UUID spaceId, UUID userId);

    default boolean isHousehold(UUID spaceId) {
        return !memberIds(spaceId).isEmpty();
    }
}
