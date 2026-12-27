package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.NotFoundException;

/** The space does not exist, or the user cannot access it. */
public class SpaceNotFoundException extends NotFoundException {

    public SpaceNotFoundException() {
        super("identity.space.not_found");
    }
}
