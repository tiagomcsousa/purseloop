package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import java.util.Comparator;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Stream;

/** Entries, transfers and shares have one order, newest first. The cursor is null on the last page. */
public record EntryPage(
        List<Entry> entries, List<Transfer> transfers, List<PersonalShare> shares, EntryCursor nextCursor) {

    /** All lists start at the same place. Each needs one more than the size if it has more. */
    public static EntryPage firstOf(
            List<Entry> entries, List<Transfer> transfers, List<PersonalShare> shares, int size) {
        var places = Stream.of(
                        entries.stream().map(EntryCursor::at),
                        transfers.stream().map(EntryCursor::at),
                        shares.stream().map(EntryCursor::at))
                .flatMap(Function.identity())
                .sorted(Comparator.reverseOrder())
                .toList();
        if (places.size() <= size) {
            return new EntryPage(entries, transfers, shares, null);
        }
        var last = places.get(size - 1);
        return new EntryPage(
                upTo(last, entries, EntryCursor::at),
                upTo(last, transfers, EntryCursor::at),
                upTo(last, shares, EntryCursor::at),
                last);
    }

    private static <T> List<T> upTo(EntryCursor last, List<T> rows, Function<T, EntryCursor> place) {
        return rows.stream()
                .filter(row -> place.apply(row).compareTo(last) >= 0)
                .toList();
    }
}
