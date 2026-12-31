package io.github.tiagomcsousa.purseloop.finance.internal.domain.entry;

import jakarta.persistence.Embeddable;
import java.math.BigDecimal;
import java.util.UUID;

/** In the currency of its entry. Only a split by percentages has a percentage. */
@Embeddable
record EntryShare(UUID spaceId, BigDecimal amount, BigDecimal percentage) {}
