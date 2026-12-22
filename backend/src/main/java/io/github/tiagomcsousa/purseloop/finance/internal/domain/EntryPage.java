package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import java.util.List;

/** The cursor is null on the last page. */
public record EntryPage(List<Entry> entries, EntryCursor nextCursor) {}
