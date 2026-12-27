package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Transfer;
import java.time.LocalDate;
import java.util.UUID;

record TransferResponse(UUID id, UUID fromId, UUID toId, String amount, String currency, LocalDate date, UUID addedBy) {

    static TransferResponse from(Transfer transfer) {
        return new TransferResponse(
                transfer.id(),
                transfer.fromId(),
                transfer.toId(),
                transfer.money().amount().toPlainString(),
                transfer.money().currency().getCurrencyCode(),
                transfer.date(),
                transfer.addedBy());
    }
}
