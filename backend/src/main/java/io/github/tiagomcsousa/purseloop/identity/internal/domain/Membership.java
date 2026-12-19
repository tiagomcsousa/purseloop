package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.UUID;

@Embeddable
public record Membership(
        UUID userId, @Enumerated(EnumType.STRING) Role role) {}
