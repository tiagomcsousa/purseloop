package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.UUID;

/** The place of an entry in the list. The next page starts after it, even if entries were added in the meantime. */
public record EntryCursor(LocalDate date, UUID id) {

    private static final UUID LOWEST_ID = new UUID(0, 0);

    static EntryCursor startOf(Period period) {
        return new EntryCursor(period.lastDay().plusDays(1), LOWEST_ID);
    }

    static EntryCursor at(Entry entry) {
        return new EntryCursor(entry.date(), entry.id());
    }

    public static EntryCursor parse(String text) {
        try {
            var parts = text.split("_", 2);
            return new EntryCursor(LocalDate.parse(parts[0]), UUID.fromString(parts[1]));
        } catch (DateTimeException | IllegalArgumentException | ArrayIndexOutOfBoundsException exception) {
            throw new BrokenRuleException("finance.entry.cursor_invalid");
        }
    }

    @Override
    public String toString() {
        return date + "_" + id;
    }
}
