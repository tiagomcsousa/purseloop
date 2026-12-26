package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.Currency;
import java.util.UUID;

/** What a user can see of a space. The names are missing in a personal space. */
public record SpaceAccess(
        UUID spaceId, SpaceType type, Role role, Currency defaultCurrency, String name, String displayName) {

    public SpaceAccess {
        defaultCurrency = defaultCurrency == null ? Space.INITIAL_CURRENCY : defaultCurrency;
    }
}
