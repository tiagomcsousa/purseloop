package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.Currency;
import java.util.List;
import java.util.UUID;

/** Totals are separate for each currency and never added together (ADR-0014). */
public record Summary(List<CurrencyTotals> totals, List<CategorySpending> categories) {

    public record CurrencyTotals(Money spent, Money earned) {}

    public record CategorySpending(UUID categoryId, Money spent) {}

    public static Summary of(List<CategoryTotal> categoryTotals) {
        var totals = categoryTotals.stream()
                .map(CategoryTotal::currency)
                .distinct()
                .sorted(Comparator.comparing(Currency::getCurrencyCode))
                .map(currency -> new CurrencyTotals(
                        sum(categoryTotals, currency, EntryKind.EXPENSE),
                        sum(categoryTotals, currency, EntryKind.INCOME)))
                .toList();
        var spending = categoryTotals.stream()
                .filter(total -> total.kind() == EntryKind.EXPENSE)
                .sorted(Comparator.comparing(
                                (CategoryTotal total) -> total.currency().getCurrencyCode())
                        .thenComparing(CategoryTotal::amount, Comparator.reverseOrder())
                        .thenComparing(CategoryTotal::categoryId))
                .map(total -> new CategorySpending(total.categoryId(), new Money(total.amount(), total.currency())))
                .toList();
        return new Summary(totals, spending);
    }

    private static Money sum(List<CategoryTotal> totals, Currency currency, EntryKind kind) {
        var amount = totals.stream()
                .filter(total -> total.kind() == kind && total.currency().equals(currency))
                .map(CategoryTotal::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Money(amount, currency);
    }
}
