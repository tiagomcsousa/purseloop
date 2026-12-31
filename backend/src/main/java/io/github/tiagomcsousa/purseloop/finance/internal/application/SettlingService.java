package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.Positions;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.SharedAccountRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.Transfer;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.TransferDetails;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.TransferRepository;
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
    private final SharedAccountRepository sharedAccounts;
    private final Households households;
    private final RetryingTransactions transactions;

    SettlingService(
            TransferRepository transfers,
            EntryRepository entries,
            SharedAccountRepository sharedAccounts,
            Households households,
            RetryingTransactions transactions) {
        this.transfers = transfers;
        this.entries = entries;
        this.sharedAccounts = sharedAccounts;
        this.households = households;
        this.transactions = transactions;
    }

    public List<Positions> positions(UUID spaceId) {
        // In one transaction, so that all totals are from the same moment.
        return transactions.execute(() -> positionsOf(spaceId, inHousehold(households.memberIds(spaceId))));
    }

    List<Positions> positionsOf(UUID spaceId, List<UUID> members) {
        return Positions.of(
                members,
                entries.totalsPaid(spaceId),
                transfers.totalsMade(spaceId),
                transfers.totalsReceived(spaceId),
                entries.totalsOfShares(spaceId));
    }

    public Transfer add(UUID spaceId, UUID userId, SaveId saveId, TransferDetails details) {
        return transactions.executeFindOrCreate(() -> {
            var members = inHousehold(households.memberIdsForChange(spaceId, userId));
            var saved = transfers.findBySaveIdAndSpaceId(saveId.value(), spaceId);
            if (saved.isPresent()) {
                // The user may have corrected something before trying again.
                change(saved.get(), details, members);
                return saved.get();
            }
            if (details.usesSharedAccount()) sharedAccounts.use(spaceId);
            return transfers.save(new Transfer(spaceId, saveId, userId, details, members));
        });
    }

    public Transfer change(UUID spaceId, UUID userId, UUID id, TransferDetails details) {
        return transactions.execute(() -> {
            var members = households.memberIdsForChange(spaceId, userId);
            var transfer = find(spaceId, id);
            change(transfer, details, members);
            return transfer;
        });
    }

    public void delete(UUID spaceId, UUID userId, UUID id) {
        transactions.execute(() -> {
            var members = households.memberIdsForChange(spaceId, userId);
            var transfer = find(spaceId, id);
            transfer.requireUnlocked(members);
            if (transfer.usesSharedAccount()) sharedAccounts.use(spaceId);
            transfers.delete(transfer);
            return transfer;
        });
    }

    private void change(Transfer transfer, TransferDetails details, List<UUID> members) {
        transfer.requireUnlocked(members);
        if (transfer.usesSharedAccount() || details.usesSharedAccount()) {
            sharedAccounts.use(transfer.spaceId());
        }
        transfer.change(details, members);
    }

    private Transfer find(UUID spaceId, UUID id) {
        return transfers
                .findByIdAndSpaceId(id, spaceId)
                .orElseThrow(() -> new NotFoundException("finance.transfer.not_found"));
    }

    private static List<UUID> inHousehold(List<UUID> members) {
        if (members.isEmpty()) {
            throw new NotFoundException("finance.transfer.not_in_household");
        }
        return members;
    }
}
