package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.Currency;
import java.util.List;
import java.util.UUID;

/** Totals are separate for each currency and never added together (ADR-0014). */
public record Summary(List<CurrencyTotals> totals, List<CategorySummary> categories) {

    public record CurrencyTotals(Money spent, Money earned) {}

    public record CategorySummary(EntryKind kind, UUID categoryId, Money total) {}

    public static Summary of(List<CategoryTotal> categoryTotals) {
        var totals = categoryTotals.stream()
                .map(CategoryTotal::currency)
                .distinct()
                .sorted(Comparator.comparing(Currency::getCurrencyCode))
                .map(currency -> new CurrencyTotals(
                        sum(categoryTotals, currency, EntryKind.EXPENSE),
                        sum(categoryTotals, currency, EntryKind.INCOME)))
                .toList();
        var categories = categoryTotals.stream()
                .sorted(Comparator.comparing(CategoryTotal::kind)
                        .thenComparing(total -> total.currency().getCurrencyCode())
                        .thenComparing(CategoryTotal::amount, Comparator.reverseOrder())
                        .thenComparing(CategoryTotal::categoryId))
                .map(total -> new CategorySummary(
                        total.kind(), total.categoryId(), new Money(total.amount(), total.currency())))
                .toList();
        return new Summary(totals, categories);
    }

    private static Money sum(List<CategoryTotal> totals, Currency currency, EntryKind kind) {
        var amount = totals.stream()
                .filter(total -> total.kind() == kind && total.currency().equals(currency))
                .map(CategoryTotal::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Money(amount, currency);
    }
}
