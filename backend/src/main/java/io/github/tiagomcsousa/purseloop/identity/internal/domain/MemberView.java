package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.UUID;

/** What the members of a household see of each other. */
public record MemberView(UUID userId, String displayName, Role role) {}
