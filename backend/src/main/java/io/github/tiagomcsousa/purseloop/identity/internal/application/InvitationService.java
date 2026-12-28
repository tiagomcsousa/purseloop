package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.internal.domain.AlreadyInHouseholdException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.DisplayName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMember;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMemberRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdNotFoundException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Invitation;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationNotFoundException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationSecret;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Space;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceRepository;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InvitationService {

    private final InvitationRepository invitations;
    private final SpaceRepository spaces;
    private final HouseholdMemberRepository members;
    private final HouseholdService households;
    private final RetryingTransactions transactions;

    InvitationService(
            InvitationRepository invitations,
            SpaceRepository spaces,
            HouseholdMemberRepository members,
            HouseholdService households,
            RetryingTransactions transactions) {
        this.invitations = invitations;
        this.spaces = spaces;
        this.members = members;
        this.households = households;
        this.transactions = transactions;
    }

    public NewInvitation create(UUID spaceId, UUID userId) {
        return transactions.execute(() -> {
            var household = household(spaceId);
            household.pinMembers();
            household.requireMember(userId);
            household.requireHouseholdOwner(userId);
            var secret = InvitationSecret.random();
            return new NewInvitation(invitations.save(new Invitation(spaceId, secret)), secret);
        });
    }

    @Transactional(readOnly = true)
    public List<Invitation> findOpen(UUID spaceId, UUID userId) {
        household(spaceId).requireHouseholdOwner(userId);
        return invitations.findOpen(spaceId, Instant.now());
    }

    public void cancel(UUID spaceId, UUID userId, UUID invitationId) {
        transactions.execute(() -> {
            household(spaceId).requireHouseholdOwner(userId);
            var invitation =
                    invitations.findByIdAndSpaceId(invitationId, spaceId).orElseThrow(InvitationNotFoundException::new);
            invitation.cancel();
            return invitation;
        });
    }

    /** The name of the household, if the user can join it. Changes nothing. */
    @Transactional(readOnly = true)
    public String preview(UUID userId, InvitationSecret secret) {
        var invitation = find(secret);
        var current = members.findByUserId(userId);
        if (current.filter(member -> member.isIn(invitation.spaceId())).isPresent()) {
            throw AlreadyInHouseholdException.sameHousehold();
        }
        invitation.requireOpen();
        if (current.isPresent()) {
            throw AlreadyInHouseholdException.otherHousehold();
        }
        return household(invitation.spaceId()).name();
    }

    /** Joining again, for example after a lost response, only changes the display name to the latest one. */
    public SpaceAccess join(UUID userId, InvitationSecret secret, DisplayName displayName) {
        // Using two links at once breaks the primary key of the members. The next attempt then finds the household.
        transactions.executeFindOrCreate(() -> {
            var invitation = find(secret);
            var current = members.findByUserId(userId);
            if (current.filter(member -> member.isIn(invitation.spaceId())).isPresent()) {
                current.get().changeDisplayName(displayName);
                return current.get();
            }
            invitation.use();
            if (current.isPresent()) {
                throw AlreadyInHouseholdException.otherHousehold();
            }
            // Three aggregates in one transaction: a used link and its new member only exist together (ADR-0012).
            household(invitation.spaceId()).addMember(userId);
            return members.save(new HouseholdMember(userId, invitation.spaceId(), displayName));
        });
        return households.accessOf(userId);
    }

    private Invitation find(InvitationSecret secret) {
        return invitations.findBySecretHash(secret.hash()).orElseThrow(InvitationNotFoundException::new);
    }

    private Space household(UUID spaceId) {
        return spaces.findById(spaceId).orElseThrow(HouseholdNotFoundException::new);
    }
}
