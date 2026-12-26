package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import io.github.tiagomcsousa.purseloop.shared.NotFoundException;

public class InvitationNotFoundException extends NotFoundException {

    public InvitationNotFoundException() {
        super("identity.invitation.not_found");
    }
}
