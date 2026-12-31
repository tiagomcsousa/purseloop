package io.github.tiagomcsousa.purseloop.finance.internal.domain.overview;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.HouseholdCategory;
import java.math.BigDecimal;
import java.util.Currency;

public record ShareTotal(HouseholdCategory category, Currency currency, BigDecimal amount) {}
