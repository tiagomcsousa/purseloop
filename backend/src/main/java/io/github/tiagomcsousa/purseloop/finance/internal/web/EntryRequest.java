package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryDetails;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** The save ID and the personal entry to move are only for a new entry. A change already names its entry. */
record EntryRequest(
        String saveId,
        UUID personalEntryId,
        EntryKind kind,
        BigDecimal amount,
        String currency,
        LocalDate date,
        UUID categoryId,
        String counterparty,
        String description,
        UUID payerId,
        Boolean paidFromSharedAccount,
        SplitRequest split) {

    EntryDetails toDetails() {
        return new EntryDetails(
                kind,
                Money.of(amount, currency),
                date,
                categoryId,
                counterparty,
                description,
                payerId,
                Boolean.TRUE.equals(paidFromSharedAccount),
                split == null ? null : split.toSplit());
    }
}
