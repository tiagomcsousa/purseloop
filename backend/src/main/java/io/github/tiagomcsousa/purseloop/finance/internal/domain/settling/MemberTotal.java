package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import java.math.BigDecimal;
import java.util.Currency;
import java.util.UUID;

public record MemberTotal(UUID memberId, Currency currency, BigDecimal amount) {}
