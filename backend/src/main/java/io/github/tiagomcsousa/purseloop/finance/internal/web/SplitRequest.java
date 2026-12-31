package io.github.tiagomcsousa.purseloop.finance.internal.web;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.Split;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.SplitMethod;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/** An equal split has member IDs. The others have shares, each with an amount or a percentage. */
record SplitRequest(SplitMethod method, Set<UUID> memberIds, List<ShareRequest> shares) {

    record ShareRequest(UUID memberId, BigDecimal amount, BigDecimal percentage) {}

    Split toSplit() {
        require(method != null, "finance.entry.split_missing");
        return switch (method) {
            case EQUAL -> Split.equally(memberIds == null ? Set.of() : memberIds);
            case EXACT -> Split.byAmounts(valuesOf(ShareRequest::amount));
            case PERCENTAGE -> Split.byPercentages(valuesOf(ShareRequest::percentage));
        };
    }

    private Map<UUID, BigDecimal> valuesOf(Function<ShareRequest, BigDecimal> value) {
        var values = new HashMap<UUID, BigDecimal>();
        for (var share : shares == null ? List.<ShareRequest>of() : shares) {
            require(share != null && !values.containsKey(share.memberId()), "finance.entry.split_share_invalid");
            values.put(share.memberId(), value.apply(share));
        }
        return values;
    }
}
