package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import java.util.UUID;

/** A share as the personal space shows it. Only a category that the household created has a household category. */
public record PersonalShare(OwnShare share, UUID categoryId, HouseholdCategory householdCategory) {}
