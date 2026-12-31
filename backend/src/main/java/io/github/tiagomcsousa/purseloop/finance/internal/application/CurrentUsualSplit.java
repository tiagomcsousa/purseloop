package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.Split;

/** It was reset if it went back to equal because someone joined or left, and nobody has set it since. */
public record CurrentUsualSplit(Split split, boolean wasReset) {}
