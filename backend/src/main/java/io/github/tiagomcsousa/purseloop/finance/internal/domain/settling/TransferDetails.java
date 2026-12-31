package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

/** Each side is a member or the shared account. */
public record TransferDetails(
        UUID fromId, boolean fromSharedAccount, UUID toId, boolean toSharedAccount, Money money, LocalDate date) {

    public TransferDetails {
        require(fromId != null || fromSharedAccount, "finance.transfer.person_missing");
        require(toId != null || toSharedAccount, "finance.transfer.person_missing");
        require(fromId == null || !fromSharedAccount, "finance.transfer.person_ambiguous");
        require(toId == null || !toSharedAccount, "finance.transfer.person_ambiguous");
        require(!Objects.equals(fromId, toId), "finance.transfer.same_person");
        require(money.isPositive(), "finance.transfer.amount_not_positive");
        require(date != null, "finance.transfer.date_missing");
        require(Period.EVERYTHING.contains(date), "finance.transfer.date_out_of_range");
    }

    public boolean usesSharedAccount() {
        return fromSharedAccount || toSharedAccount;
    }
}
