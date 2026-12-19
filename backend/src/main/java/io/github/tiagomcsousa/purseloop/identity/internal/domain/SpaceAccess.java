package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.UUID;

public record SpaceAccess(UUID spaceId, SpaceType type, Role role) {}
