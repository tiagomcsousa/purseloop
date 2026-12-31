package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Currency;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/** The position of every member in one currency, in the order they joined (ADR-0017). */
public record Positions(Currency currency, Map<UUID, BigDecimal> amounts) {

    /** One for each currency with something left to settle. */
    public static List<Positions> of(
            List<UUID> membersInOrder,
            List<MemberTotal> paid,
            List<MemberTotal> transfersMade,
            List<MemberTotal> transfersReceived,
            List<MemberTotal> shares) {
        var byCurrency = new TreeMap<Currency, Map<UUID, BigDecimal>>(Comparator.comparing(Currency::getCurrencyCode));
        for (var totals : List.of(paid, transfersMade)) {
            totals.forEach(total -> add(byCurrency, membersInOrder, total, total.amount()));
        }
        for (var totals : List.of(transfersReceived, shares)) {
            totals.forEach(total ->
                    add(byCurrency, membersInOrder, total, total.amount().negate()));
        }
        return byCurrency.entrySet().stream()
                .map(each -> new Positions(each.getKey(), Collections.unmodifiableMap(each.getValue())))
                .filter(Positions::isUnsettled)
                .toList();
    }

    private static void add(
            Map<Currency, Map<UUID, BigDecimal>> byCurrency,
            List<UUID> membersInOrder,
            MemberTotal total,
            BigDecimal amount) {
        var amounts = byCurrency.computeIfAbsent(total.currency(), currency -> {
            var zeros = new LinkedHashMap<UUID, BigDecimal>();
            membersInOrder.forEach(member -> zeros.put(member, BigDecimal.ZERO));
            return zeros;
        });
        amounts.computeIfPresent(total.memberId(), (member, before) -> before.add(amount));
    }

    public boolean isSettledFor(UUID memberId) {
        return amounts.get(memberId).signum() == 0;
    }

    private boolean isUnsettled() {
        return amounts.values().stream().anyMatch(amount -> amount.signum() != 0);
    }

    /**
     * The shared account first: members add what it is short of, or take out what it has too much. Then whoever is
     * furthest behind pays whoever is furthest ahead. Each transfer settles at least one of the two sides.
     */
    public List<SuggestedTransfer> suggestedTransfers() {
        var left = new LinkedHashMap<>(amounts);
        var suggested = new ArrayList<SuggestedTransfer>();
        var inAccount = left.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        while (inAccount.signum() < 0) {
            var from = furthest(left, Comparator.reverseOrder());
            var amount = left.get(from).max(inAccount).negate();
            suggested.add(new SuggestedTransfer(from, null, new Money(amount, currency)));
            left.merge(from, amount, BigDecimal::add);
            inAccount = inAccount.add(amount);
        }
        while (inAccount.signum() > 0) {
            var to = furthest(left, Comparator.naturalOrder());
            var amount = left.get(to).min(inAccount);
            suggested.add(new SuggestedTransfer(null, to, new Money(amount, currency)));
            left.merge(to, amount.negate(), BigDecimal::add);
            inAccount = inAccount.subtract(amount);
        }
        while (true) {
            var from = furthest(left, Comparator.reverseOrder());
            var to = furthest(left, Comparator.naturalOrder());
            var amount = left.get(from).negate().min(left.get(to));
            if (amount.signum() <= 0) return suggested;
            suggested.add(new SuggestedTransfer(from, to, new Money(amount, currency)));
            left.merge(from, amount, BigDecimal::add);
            left.merge(to, amount.negate(), BigDecimal::add);
        }
    }

    /** Whoever joined first, if several are equally far. */
    private static UUID furthest(Map<UUID, BigDecimal> amounts, Comparator<BigDecimal> order) {
        return amounts.entrySet().stream()
                .reduce((first, next) -> order.compare(next.getValue(), first.getValue()) > 0 ? next : first)
                .orElseThrow()
                .getKey();
    }
}
