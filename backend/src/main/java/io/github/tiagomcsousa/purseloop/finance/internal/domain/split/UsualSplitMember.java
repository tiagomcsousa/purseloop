package io.github.tiagomcsousa.purseloop.finance.internal.domain.split;

import jakarta.persistence.Embeddable;
import java.math.BigDecimal;
import java.util.UUID;

/** Someone who was in the household when the usual split was set, also if it leaves them out. */
@Embeddable
record UsualSplitMember(UUID spaceId, boolean inSplit, BigDecimal percentage) {}
