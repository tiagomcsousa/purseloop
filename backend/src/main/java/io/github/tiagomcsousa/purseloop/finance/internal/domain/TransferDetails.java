package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.time.LocalDate;
import java.util.UUID;

public record TransferDetails(UUID fromId, UUID toId, Money money, LocalDate date) {

    public TransferDetails {
        require(fromId != null && toId != null, "finance.transfer.person_missing");
        require(!fromId.equals(toId), "finance.transfer.same_person");
        require(money.isPositive(), "finance.transfer.amount_not_positive");
        require(date != null, "finance.transfer.date_missing");
        require(Period.EVERYTHING.contains(date), "finance.transfer.date_out_of_range");
    }
}
