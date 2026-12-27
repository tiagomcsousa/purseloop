package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Entries and transfers share one order, newest first. The cursor is null on the last page. */
public record EntryPage(List<Entry> entries, List<Transfer> transfers, EntryCursor nextCursor) {

    /** Both lists start at the same place. Each needs one more than the size if it has more. */
    public static EntryPage firstOf(List<Entry> entries, List<Transfer> transfers, int size) {
        var places = new ArrayList<EntryCursor>();
        entries.forEach(entry -> places.add(EntryCursor.at(entry)));
        transfers.forEach(transfer -> places.add(EntryCursor.at(transfer)));
        if (places.size() <= size) {
            return new EntryPage(entries, transfers, null);
        }
        places.sort(Comparator.reverseOrder());
        var last = places.get(size - 1);
        return new EntryPage(
                entries.stream()
                        .filter(entry -> EntryCursor.at(entry).compareTo(last) >= 0)
                        .toList(),
                transfers.stream()
                        .filter(transfer -> EntryCursor.at(transfer).compareTo(last) >= 0)
                        .toList(),
                last);
    }
}
