package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Transfer;
import java.time.LocalDate;
import java.util.UUID;

record TransferResponse(
        UUID id,
        UUID fromId,
        boolean fromSharedAccount,
        UUID toId,
        boolean toSharedAccount,
        String amount,
        String currency,
        LocalDate date,
        UUID addedBy,
        boolean locked) {

    /** One that was just saved, which nobody can do with a locked one. */
    static TransferResponse unlocked(Transfer transfer) {
        return from(transfer, false);
    }

    static TransferResponse from(Transfer transfer, boolean locked) {
        return new TransferResponse(
                transfer.id(),
                transfer.fromId(),
                transfer.fromId() == null,
                transfer.toId(),
                transfer.toId() == null,
                transfer.money().amount().toPlainString(),
                transfer.money().currency().getCurrencyCode(),
                transfer.date(),
                transfer.addedBy(),
                locked);
    }
}
