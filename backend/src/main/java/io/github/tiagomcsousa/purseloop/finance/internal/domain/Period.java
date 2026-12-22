package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.YearMonth;

/** A calendar month, such as 2026-12. */
public record Period(LocalDate firstDay, LocalDate lastDay) {

    public static Period parse(String text) {
        try {
            var month = YearMonth.parse(text);
            return new Period(month.atDay(1), month.atEndOfMonth());
        } catch (DateTimeException exception) {
            throw new BrokenRuleException("finance.period.invalid");
        }
    }
}
