package io.github.tiagomcsousa.purseloop.finance.internal.application;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.TransferRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.UsualSplit;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.UsualSplitRepository;
import io.github.tiagomcsousa.purseloop.identity.HouseholdDeparture;
import io.github.tiagomcsousa.purseloop.identity.Households;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class DepartureService implements HouseholdDeparture {

    private static final int BATCH = 1000;

    private final SettlingService settlingService;
    private final TransferRepository transfers;
    private final UsualSplitRepository usualSplits;
    private final Households households;

    DepartureService(
            SettlingService settlingService,
            TransferRepository transfers,
            UsualSplitRepository usualSplits,
            Households households) {
        this.settlingService = settlingService;
        this.transfers = transfers;
        this.usualSplits = usualSplits;
        this.households = households;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void beforeDeparture(UUID spaceId, UUID userId) {
        var unsettled = settlingService.positionsOf(spaceId, households.memberIds(spaceId));
        require(unsettled.stream().allMatch(each -> each.isSettledFor(userId)), "finance.member.not_settled");
        usualSplits.findBySpaceId(spaceId).ifPresent(UsualSplit::reset);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean deleteBatchAfterClosing(UUID spaceId) {
        var batch = transfers.findBySpaceId(spaceId, Limit.of(BATCH));
        batch.forEach(transfers::delete);
        return batch.size() == BATCH;
    }
}
