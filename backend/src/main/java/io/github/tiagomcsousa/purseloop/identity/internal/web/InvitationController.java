package io.github.tiagomcsousa.purseloop.identity.internal.web;

import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.identity.internal.application.InvitationService;
import io.github.tiagomcsousa.purseloop.identity.internal.application.NewInvitation;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.DisplayName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationSecret;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The secret is only ever in a body: paths and queries end up in logs. Spring's debug log prints bodies with
 * {@code toString}, so that hides it.
 */
@RestController
class InvitationController {

    private final InvitationService invitationService;
    private final CurrentUser currentUser;

    InvitationController(InvitationService invitationService, CurrentUser currentUser) {
        this.invitationService = invitationService;
        this.currentUser = currentUser;
    }

    @PostMapping("/api/spaces/{spaceId}/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    NewInvitationResponse create(@PathVariable UUID spaceId) {
        return NewInvitationResponse.from(invitationService.create(spaceId, currentUser.id()));
    }

    @GetMapping("/api/spaces/{spaceId}/invitations")
    List<InvitationResponse> open(@PathVariable UUID spaceId) {
        return invitationService.findOpen(spaceId, currentUser.id()).stream()
                .map(invitation ->
                        new InvitationResponse(invitation.id(), invitation.createdAt(), invitation.expiresAt()))
                .toList();
    }

    @DeleteMapping("/api/spaces/{spaceId}/invitations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancel(@PathVariable UUID spaceId, @PathVariable UUID id) {
        invitationService.cancel(spaceId, currentUser.id(), id);
    }

    @PostMapping("/api/invitations/preview")
    PreviewResponse preview(@RequestBody PreviewRequest request) {
        return new PreviewResponse(invitationService.preview(currentUser.id(), new InvitationSecret(request.secret())));
    }

    @PostMapping("/api/invitations/join")
    SpaceResponse join(@RequestBody JoinRequest request) {
        return SpaceResponse.from(invitationService.join(
                currentUser.id(), new InvitationSecret(request.secret()), new DisplayName(request.displayName())));
    }

    record InvitationResponse(UUID id, Instant createdAt, Instant expiresAt) {}

    record NewInvitationResponse(UUID id, Instant createdAt, Instant expiresAt, String secret) {

        static NewInvitationResponse from(NewInvitation created) {
            var invitation = created.invitation();
            return new NewInvitationResponse(
                    invitation.id(),
                    invitation.createdAt(),
                    invitation.expiresAt(),
                    created.secret().value());
        }

        @Override
        public String toString() {
            return "NewInvitationResponse[hidden]";
        }
    }

    record PreviewRequest(String secret) {

        @Override
        public String toString() {
            return "PreviewRequest[hidden]";
        }
    }

    record PreviewResponse(String householdName) {}

    record JoinRequest(String secret, String displayName) {

        @Override
        public String toString() {
            return "JoinRequest[hidden]";
        }
    }
}
