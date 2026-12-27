package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import jakarta.persistence.Embeddable;
import java.math.BigDecimal;
import java.util.UUID;

/** In the currency of its entry. */
@Embeddable
record EntryShare(UUID spaceId, BigDecimal amount) {}
