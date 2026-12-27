package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/** The values are amounts or percentages. An equal split has none. */
public record Split(SplitMethod method, Set<UUID> memberIds, Map<UUID, BigDecimal> values) {

    private static final BigDecimal WHOLE = BigDecimal.valueOf(100);
    private static final int PERCENTAGE_DECIMALS = 2;

    public Split {
        require(!memberIds.isEmpty(), "finance.entry.split_empty");
        if (method == SplitMethod.PERCENTAGE) {
            // Before they are added up, because a percentage like 1e999999999 would be written out digit by digit.
            require(values.values().stream().allMatch(Split::isPercentage), "finance.entry.split_share_invalid");
            requireSum(values, WHOLE);
        }
    }

    public static Split equally(Set<UUID> memberIds) {
        return new Split(SplitMethod.EQUAL, memberIds, Map.of());
    }

    public static Split byAmounts(Map<UUID, BigDecimal> amounts) {
        return byValues(SplitMethod.EXACT, amounts);
    }

    public static Split byPercentages(Map<UUID, BigDecimal> percentages) {
        return byValues(SplitMethod.PERCENTAGE, percentages);
    }

    /** Members with nothing are left out. */
    private static Split byValues(SplitMethod method, Map<UUID, BigDecimal> values) {
        var used = new HashMap<>(values);
        used.values().removeIf(value -> value == null || value.signum() == 0);
        require(used.values().stream().allMatch(value -> value.signum() > 0), "finance.entry.split_share_invalid");
        var unmodifiable = Collections.unmodifiableMap(used);
        return new Split(method, unmodifiable.keySet(), unmodifiable);
    }

    private static boolean isPercentage(BigDecimal value) {
        return value.stripTrailingZeros().scale() <= PERCENTAGE_DECIMALS && value.compareTo(WHOLE) <= 0;
    }

    private static void requireSum(Map<UUID, BigDecimal> values, BigDecimal expected) {
        var sum = values.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        require(sum.compareTo(expected) == 0, "finance.entry.split_not_adding_up");
    }

    public Map<UUID, BigDecimal> percentages() {
        return method == SplitMethod.PERCENTAGE ? values : Map.of();
    }

    /** Rounded down. The payer is null for the shared account. The rest goes to the payer, or to whoever in the split joined first. */
    Map<UUID, BigDecimal> sharesOf(Money money, UUID payerId, List<UUID> membersInOrder) {
        require(membersInOrder.containsAll(memberIds), "finance.entry.split_not_member");
        return switch (method) {
            case EXACT -> exactShares(money);
            case EQUAL -> {
                var count = BigDecimal.valueOf(memberIds.size());
                yield roundedShares(
                        money,
                        payerId,
                        membersInOrder,
                        member -> money.amount().divide(count, money.amount().scale(), RoundingMode.DOWN));
            }
            case PERCENTAGE ->
                roundedShares(
                        money,
                        payerId,
                        membersInOrder,
                        member -> money.amount()
                                .multiply(values.get(member))
                                .divide(WHOLE, money.amount().scale(), RoundingMode.DOWN));
        };
    }

    private Map<UUID, BigDecimal> exactShares(Money money) {
        var shares = new HashMap<UUID, BigDecimal>();
        values.forEach((member, amount) -> shares.put(
                member, Money.of(amount, money.currency().getCurrencyCode()).amount()));
        requireSum(shares, money.amount());
        return shares;
    }

    private Map<UUID, BigDecimal> roundedShares(
            Money money, UUID payerId, List<UUID> membersInOrder, Function<UUID, BigDecimal> shareOf) {
        var shares = new HashMap<UUID, BigDecimal>();
        memberIds.forEach(member -> shares.put(member, shareOf.apply(member)));
        var rest = money.amount().subtract(shares.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add));
        var takesRest = payerId != null && memberIds.contains(payerId)
                ? payerId
                : membersInOrder.stream()
                        .filter(memberIds::contains)
                        .findFirst()
                        .orElseThrow();
        shares.merge(takesRest, rest, BigDecimal::add);
        return shares;
    }
}
