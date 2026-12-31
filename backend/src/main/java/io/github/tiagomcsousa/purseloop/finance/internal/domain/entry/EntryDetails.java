package io.github.tiagomcsousa.purseloop.finance.internal.domain.entry;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.Split;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.time.LocalDate;
import java.util.UUID;

/** Only household expenses have a split, and a payer: a member or the shared account. */
public record EntryDetails(
        EntryKind kind,
        Money money,
        LocalDate date,
        UUID categoryId,
        String counterparty,
        String description,
        UUID payerId,
        boolean paidFromSharedAccount,
        Split split) {

    public EntryDetails {
        require(kind != null, "finance.entry.kind_missing");
        require(money.isPositive(), "finance.entry.amount_not_positive");
        require(date != null, "finance.entry.date_missing");
        require(Period.EVERYTHING.contains(date), "finance.entry.date_out_of_range");
        require(categoryId != null, "finance.entry.category_missing");
    }
}
