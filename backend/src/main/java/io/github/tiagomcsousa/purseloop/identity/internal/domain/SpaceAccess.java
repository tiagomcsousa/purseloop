package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.Currency;
import java.util.UUID;

public record SpaceAccess(UUID spaceId, SpaceType type, Role role, Currency defaultCurrency) {

    public SpaceAccess {
        defaultCurrency = defaultCurrency == null ? Space.INITIAL_CURRENCY : defaultCurrency;
    }
}
