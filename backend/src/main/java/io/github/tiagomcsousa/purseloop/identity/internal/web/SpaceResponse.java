package io.github.tiagomcsousa.purseloop.identity.internal.web;

import io.github.tiagomcsousa.purseloop.identity.internal.domain.Role;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceType;
import java.util.Currency;
import java.util.UUID;

record SpaceResponse(UUID id, SpaceType type, Role role, Currency defaultCurrency, String name, String displayName) {

    static SpaceResponse from(SpaceAccess space) {
        return new SpaceResponse(
                space.spaceId(),
                space.type(),
                space.role(),
                space.defaultCurrency(),
                space.name(),
                space.displayName());
    }
}
