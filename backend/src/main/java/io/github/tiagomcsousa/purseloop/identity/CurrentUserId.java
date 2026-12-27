package io.github.tiagomcsousa.purseloop.identity;

import java.util.UUID;
import java.util.function.Supplier;

class CurrentUserId implements Supplier<UUID> {

    private final CurrentUser currentUser;

    CurrentUserId(CurrentUser currentUser) {
        this.currentUser = currentUser;
    }

    @Override
    public UUID get() {
        return currentUser.id();
    }
}
