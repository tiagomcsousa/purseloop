package io.github.tiagomcsousa.purseloop.identity;

import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

class CurrentSpaceIds implements Supplier<Set<UUID>> {

    private final CurrentUser currentUser;

    CurrentSpaceIds(CurrentUser currentUser) {
        this.currentUser = currentUser;
    }

    @Override
    public Set<UUID> get() {
        return currentUser.spaceIds();
    }
}
