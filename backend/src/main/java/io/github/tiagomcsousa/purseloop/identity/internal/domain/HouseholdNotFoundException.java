package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.NotFoundException;

public class HouseholdNotFoundException extends NotFoundException {

    public HouseholdNotFoundException() {
        super("identity.household.not_found");
    }
}
