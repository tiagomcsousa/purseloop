package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Split;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.UsualSplit;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.UsualSplitRepository;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class UsualSplitService {

    private final UsualSplitRepository usualSplits;
    private final Households households;
    private final RetryingTransactions transactions;

    UsualSplitService(UsualSplitRepository usualSplits, Households households, RetryingTransactions transactions) {
        this.usualSplits = usualSplits;
        this.households = households;
        this.transactions = transactions;
    }

    public CurrentUsualSplit get(UUID spaceId) {
        var members = members(spaceId);
        return usualSplits
                .findBySpaceId(spaceId)
                .map(usual -> current(usual, members))
                .orElseGet(() -> new CurrentUsualSplit(Split.equally(Set.copyOf(members)), false));
    }

    public CurrentUsualSplit set(UUID spaceId, Split split, Set<UUID> knownMembers) {
        return transactions.executeFindOrCreate(() -> {
            var members = members(spaceId);
            var usual = usualSplits.findBySpaceId(spaceId).orElseGet(() -> new UsualSplit(spaceId));
            usual.change(split, knownMembers, members);
            return current(usualSplits.save(usual), members);
        });
    }

    private static CurrentUsualSplit current(UsualSplit usual, List<UUID> members) {
        return new CurrentUsualSplit(usual.splitFor(members), usual.wasResetFor(members));
    }

    private List<UUID> members(UUID spaceId) {
        var members = households.memberIds(spaceId);
        if (members.isEmpty()) {
            throw new NotFoundException("finance.usual_split.not_in_household");
        }
        return members;
    }
}
