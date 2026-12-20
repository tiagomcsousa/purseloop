package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import java.util.UUID;

public record KnownCounterparty(EntryKind kind, String name, UUID categoryId) {}
