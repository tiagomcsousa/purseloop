package io.github.tiagomcsousa.purseloop.identity;

import java.util.List;
import java.util.UUID;

public interface Households {

    /** The current members in the order they joined, or nobody if the space is not a household. */
    List<UUID> memberIds(UUID spaceId);

    default boolean isHousehold(UUID spaceId) {
        return !memberIds(spaceId).isEmpty();
    }
}
