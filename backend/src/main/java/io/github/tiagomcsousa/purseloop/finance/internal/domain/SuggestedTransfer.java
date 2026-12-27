package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.util.UUID;

/** A side without an ID is the shared account. */
public record SuggestedTransfer(UUID fromId, UUID toId, Money money) {}
