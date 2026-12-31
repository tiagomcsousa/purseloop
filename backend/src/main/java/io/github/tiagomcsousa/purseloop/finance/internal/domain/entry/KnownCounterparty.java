package io.github.tiagomcsousa.purseloop.finance.internal.domain.entry;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import java.util.UUID;

public record KnownCounterparty(EntryKind kind, String name, UUID categoryId) {}
