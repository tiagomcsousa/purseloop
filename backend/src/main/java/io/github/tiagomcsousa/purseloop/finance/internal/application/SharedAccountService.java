package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.SharedAccount;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.SharedAccountRepository;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SharedAccountService {

    private final SharedAccountRepository sharedAccounts;
    private final SettlingService settlingService;
    private final Households households;
    private final RetryingTransactions transactions;

    SharedAccountService(
            SharedAccountRepository sharedAccounts,
            SettlingService settlingService,
            Households households,
            RetryingTransactions transactions) {
        this.sharedAccounts = sharedAccounts;
        this.settlingService = settlingService;
        this.households = households;
        this.transactions = transactions;
    }

    public boolean isEnabled(UUID spaceId) {
        members(spaceId);
        return sharedAccounts
                .findBySpaceId(spaceId)
                .map(SharedAccount::isEnabled)
                .orElse(false);
    }

    public boolean turnOn(UUID spaceId, UUID userId) {
        return transactions.executeFindOrCreate(() -> {
            members(spaceId);
            households.requireOwner(spaceId, userId);
            var account = sharedAccounts.findBySpaceId(spaceId).orElseGet(() -> new SharedAccount(spaceId));
            account.turnOn();
            return sharedAccounts.save(account).isEnabled();
        });
    }

    public boolean turnOff(UUID spaceId, UUID userId) {
        return transactions.execute(() -> {
            var members = members(spaceId);
            households.requireOwner(spaceId, userId);
            sharedAccounts
                    .findBySpaceId(spaceId)
                    .ifPresent(account -> account.turnOff(settlingService.positionsOf(spaceId, members)));
            return false;
        });
    }

    private List<UUID> members(UUID spaceId) {
        var members = households.memberIds(spaceId);
        if (members.isEmpty()) {
            throw new NotFoundException("finance.shared_account.not_in_household");
        }
        return members;
    }
}
