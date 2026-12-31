package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.EntryPage;
import java.util.List;

record EntryPageResponse(
        List<EntryResponse> entries,
        List<TransferResponse> transfers,
        List<OwnShareResponse> shares,
        String nextCursor) {

    static EntryPageResponse from(EntryPage page) {
        return new EntryPageResponse(
                page.entries().stream()
                        .map(entry -> EntryResponse.from(entry, entry.isLocked(page.members())))
                        .toList(),
                page.transfers().stream()
                        .map(transfer -> TransferResponse.from(transfer, transfer.isLocked(page.members())))
                        .toList(),
                page.shares().stream().map(OwnShareResponse::from).toList(),
                page.nextCursor() == null ? null : page.nextCursor().toString());
    }
}
