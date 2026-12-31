package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.util.UUID;

public record SuggestedTransfer(UUID fromId, UUID toId, Money money) {}
