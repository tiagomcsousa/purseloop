package io.github.tiagomcsousa.purseloop.finance.internal.domain.overview;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.Transfer;
import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.UUID;

/**
 * The place of an entry, a transfer or a share in the list. The next page starts after it, even if something was added
 * in the meantime.
 */
public record EntryCursor(LocalDate date, UUID id) implements Comparable<EntryCursor> {

    private static final UUID LOWEST_ID = new UUID(0, 0);

    public static EntryCursor startOf(Period period) {
        return new EntryCursor(period.lastDay().plusDays(1), LOWEST_ID);
    }

    static EntryCursor at(Entry entry) {
        return new EntryCursor(entry.date(), entry.id());
    }

    static EntryCursor at(Transfer transfer) {
        return new EntryCursor(transfer.date(), transfer.id());
    }

    static EntryCursor at(PersonalShare share) {
        return new EntryCursor(share.share().date(), share.share().entryId());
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
    public int compareTo(EntryCursor other) {
        // As text, because UUIDs compare as signed numbers in Java but not in the database.
        return Comparator.comparing(EntryCursor::date)
                .thenComparing(cursor -> cursor.id().toString())
                .compare(this, other);
    }

    @Override
    public String toString() {
        return date + "_" + id;
    }
}
