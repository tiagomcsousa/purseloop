package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.internal.domain.Invitation;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationSecret;

/** The only moment the secret is known: afterwards there is only its hash. */
public record NewInvitation(Invitation invitation, InvitationSecret secret) {}
