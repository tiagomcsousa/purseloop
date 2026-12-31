package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.Month;
import java.time.Year;
import java.time.YearMonth;

/** A calendar month, such as 2026-12, or a calendar year, such as 2026. */
public record Period(LocalDate firstDay, LocalDate lastDay) {

    private static final int FIRST_YEAR = 1900;
    private static final int LAST_YEAR = 2999;

    /** Every date that an entry can have. */
    public static final Period EVERYTHING = new Period(
            Year.of(FIRST_YEAR).atDay(1),
            Year.of(LAST_YEAR).atMonth(Month.DECEMBER).atEndOfMonth());

    public boolean contains(LocalDate date) {
        return !date.isBefore(firstDay) && !date.isAfter(lastDay);
    }

    public static Period parse(String text) {
        try {
            if (text.matches("\\d{4}")) {
                var year = Year.parse(text);
                return new Period(year.atDay(1), year.atMonth(Month.DECEMBER).atEndOfMonth());
            }
            var month = YearMonth.parse(text);
            return new Period(month.atDay(1), month.atEndOfMonth());
        } catch (DateTimeException exception) {
            throw new BrokenRuleException("finance.period.invalid");
        }
    }
}
