package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess;
import java.util.List;
import java.util.UUID;

public record UserProfile(UUID userId, List<SpaceAccess> spaces) {}
