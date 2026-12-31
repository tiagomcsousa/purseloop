package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.SplitMethod;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

record EntryResponse(
        UUID id,
        EntryKind kind,
        String amount,
        String currency,
        LocalDate date,
        UUID categoryId,
        String counterparty,
        String description,
        UUID payerId,
        boolean paidFromSharedAccount,
        UUID addedBy,
        SplitResponse split,
        boolean locked) {

    /** One that was just saved, which nobody can do with a locked one. */
    static EntryResponse unlocked(Entry entry) {
        return from(entry, false);
    }

    static EntryResponse from(Entry entry, boolean locked) {
        return new EntryResponse(
                entry.id(),
                entry.kind(),
                entry.money().amount().toPlainString(),
                entry.money().currency().getCurrencyCode(),
                entry.date(),
                entry.categoryId(),
                entry.counterparty(),
                entry.description(),
                entry.payerId(),
                entry.isPaidFromSharedAccount(),
                entry.addedBy(),
                entry.splitMethod() == null ? null : SplitResponse.from(entry),
                locked);
    }

    record SplitResponse(SplitMethod method, List<ShareResponse> shares) {

        static SplitResponse from(Entry entry) {
            return new SplitResponse(
                    entry.splitMethod(),
                    entry.shares().entrySet().stream()
                            .sorted(Map.Entry.comparingByKey())
                            .map(share -> new ShareResponse(
                                    share.getKey(),
                                    share.getValue().amount().toPlainString(),
                                    Percentages.text(entry.percentages().get(share.getKey()))))
                            .toList());
        }
    }

    record ShareResponse(UUID memberId, String amount, String percentage) {}
}
