package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Positions;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Transfer;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.TransferDetails;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.TransferRepository;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SettlingService {

    private final TransferRepository transfers;
    private final EntryRepository entries;
    private final Households households;
    private final RetryingTransactions transactions;

    SettlingService(
            TransferRepository transfers,
            EntryRepository entries,
            Households households,
            RetryingTransactions transactions) {
        this.transfers = transfers;
        this.entries = entries;
        this.households = households;
        this.transactions = transactions;
    }

    public List<Positions> positions(UUID spaceId) {
        // In one transaction, so that all totals are from the same moment and add up to zero.
        return transactions.execute(() -> Positions.of(
                members(spaceId),
                entries.totalsPaid(spaceId),
                transfers.totalsMade(spaceId),
                transfers.totalsReceived(spaceId),
                entries.totalsOfShares(spaceId)));
    }

    public Transfer add(UUID spaceId, UUID userId, SaveId saveId, TransferDetails details) {
        return transactions.executeFindOrCreate(() -> {
            var members = members(spaceId);
            var saved = transfers.findBySaveIdAndSpaceId(saveId.value(), spaceId);
            if (saved.isPresent()) {
                // The user may have corrected something before trying again.
                saved.get().change(details, members);
                return saved.get();
            }
            return transfers.save(new Transfer(spaceId, saveId, userId, details, members));
        });
    }

    public Transfer change(UUID spaceId, UUID id, TransferDetails details) {
        return transactions.execute(() -> {
            var transfer = find(spaceId, id);
            transfer.change(details, members(spaceId));
            return transfer;
        });
    }

    public void delete(UUID spaceId, UUID id) {
        transactions.execute(() -> {
            var transfer = find(spaceId, id);
            transfers.delete(transfer);
            return transfer;
        });
    }

    private Transfer find(UUID spaceId, UUID id) {
        return transfers
                .findByIdAndSpaceId(id, spaceId)
                .orElseThrow(() -> new NotFoundException("finance.transfer.not_found"));
    }

    private List<UUID> members(UUID spaceId) {
        var members = households.memberIds(spaceId);
        if (members.isEmpty()) {
            throw new NotFoundException("finance.transfer.not_in_household");
        }
        return members;
    }
}
