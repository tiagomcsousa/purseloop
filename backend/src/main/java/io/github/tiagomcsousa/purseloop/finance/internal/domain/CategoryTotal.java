package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import java.math.BigDecimal;
import java.util.Currency;
import java.util.UUID;

public record CategoryTotal(EntryKind kind, UUID categoryId, Currency currency, BigDecimal amount) {}
