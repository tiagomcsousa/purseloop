package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** How a household expense is divided, and between whom. */
public record Split(SplitMethod method, Set<UUID> memberIds) {

    public Split {
        require(method != null, "finance.entry.split_missing");
        require(!memberIds.isEmpty(), "finance.entry.split_empty");
    }

    /** Rounded down. The rest goes to the payer, or to whoever in the split joined first. */
    Map<UUID, BigDecimal> sharesOf(Money money, UUID payerId, List<UUID> membersInOrder) {
        require(membersInOrder.containsAll(memberIds), "finance.entry.split_not_member");
        var count = BigDecimal.valueOf(memberIds.size());
        var share = money.amount().divide(count, money.amount().scale(), RoundingMode.DOWN);
        var rest = money.amount().subtract(share.multiply(count));
        var takesRest = memberIds.contains(payerId)
                ? payerId
                : membersInOrder.stream()
                        .filter(memberIds::contains)
                        .findFirst()
                        .orElseThrow();
        var shares = new HashMap<UUID, BigDecimal>();
        memberIds.forEach(member -> shares.put(member, member.equals(takesRest) ? share.add(rest) : share));
        return shares;
    }
}
