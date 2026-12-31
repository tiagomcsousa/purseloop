package io.github.tiagomcsousa.purseloop.finance.internal.domain.entry;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.HouseholdCategory;
import java.math.BigDecimal;
import java.util.Currency;
import java.util.UUID;

/** Only the total of a category that the household created has a household category, in the personal space. */
public record CategoryTotal(
        EntryKind kind, UUID categoryId, Currency currency, BigDecimal amount, HouseholdCategory householdCategory) {

    public CategoryTotal(EntryKind kind, UUID categoryId, Currency currency, BigDecimal amount) {
        this(kind, categoryId, currency, amount, null);
    }

    /** For the same category and currency. */
    public CategoryTotal plus(CategoryTotal other) {
        return new CategoryTotal(kind, categoryId, currency, amount.add(other.amount), householdCategory);
    }
}
