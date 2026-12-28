package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.HouseholdDeparture;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMemberRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdNotFoundException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Invitation;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Space;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceRepository;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Not in {@link HouseholdService}, which the modules behind {@link HouseholdDeparture} depend on. */
@Service
public class MembershipService {

    private final SpaceRepository spaces;
    private final HouseholdMemberRepository members;
    private final InvitationRepository invitations;
    private final List<HouseholdDeparture> departures;
    private final RetryingTransactions transactions;

    MembershipService(
            SpaceRepository spaces,
            HouseholdMemberRepository members,
            InvitationRepository invitations,
            List<HouseholdDeparture> departures,
            RetryingTransactions transactions) {
        this.spaces = spaces;
        this.members = members;
        this.invitations = invitations;
        this.departures = departures;
        this.transactions = transactions;
    }

    /** The household closes when its last member leaves, which they can only do with {@code mayClose}. */
    public void remove(UUID spaceId, UUID removedBy, UUID userId, boolean mayClose) {
        boolean hasMoreToDelete = transactions.execute(() -> {
            var household = find(spaceId);
            household.requireCanRemove(removedBy, userId, mayClose);
            departures.forEach(departure -> departure.beforeDeparture(spaceId, userId));
            // Several aggregates in one transaction: nobody is half in a household (ADR-0012).
            var member = members.findByUserIdAndSpaceId(userId, spaceId).orElseThrow(HouseholdNotFoundException::new);
            household.removeMember(removedBy, userId, member.displayName(), mayClose);
            members.delete(member);
            if (household.isClosed()) {
                invitations.findBySpaceId(spaceId).forEach(invitations::delete);
                return deleteBatchAfterClosing(spaceId);
            }
            // They may still have one, and need a new one to come back.
            invitations.findOpen(spaceId, Instant.now()).forEach(Invitation::cancel);
            return false;
        });
        // The user has left, but the space filter still finds the rest: CurrentUser keeps its spaces for the request.
        while (hasMoreToDelete) {
            hasMoreToDelete = transactions.execute(() -> deleteBatchAfterClosing(spaceId));
        }
    }

    private boolean deleteBatchAfterClosing(UUID spaceId) {
        return departures.stream()
                .map(departure -> departure.deleteBatchAfterClosing(spaceId))
                .reduce(false, Boolean::logicalOr);
    }

    public void changeOwner(UUID spaceId, UUID changedBy, UUID newOwnerId) {
        transactions.execute(() -> {
            var household = find(spaceId);
            household.changeOwner(changedBy, newOwnerId);
            return household;
        });
    }

    private Space find(UUID spaceId) {
        return spaces.findById(spaceId).orElseThrow(HouseholdNotFoundException::new);
    }
}
