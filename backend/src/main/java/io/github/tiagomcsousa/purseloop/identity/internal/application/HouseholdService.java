package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.internal.domain.DisplayName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMember;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMemberRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdNotFoundException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Space;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceType;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class HouseholdService {

    private final SpaceRepository spaces;
    private final HouseholdMemberRepository members;
    private final RetryingTransactions transactions;

    HouseholdService(SpaceRepository spaces, HouseholdMemberRepository members, RetryingTransactions transactions) {
        this.spaces = spaces;
        this.members = members;
        this.transactions = transactions;
    }

    /** Creating it again, for example after a lost response, changes its names to the latest ones. */
    public SpaceAccess create(UUID userId, HouseholdName name, DisplayName displayName) {
        transactions.executeFindOrCreate(() -> {
            var existing = members.findByUserId(userId);
            if (existing.isPresent()) {
                find(existing.get().spaceId()).rename(userId, name);
                existing.get().changeDisplayName(displayName);
                return existing.get();
            }
            // Two aggregates in one transaction: a household without a named member is never valid (ADR-0012).
            var household = spaces.save(Space.householdOf(
                    userId, name, access(userId, SpaceType.PERSONAL).defaultCurrency()));
            return members.save(new HouseholdMember(userId, household.id(), displayName));
        });
        return access(userId, SpaceType.HOUSEHOLD);
    }

    public void rename(UUID spaceId, UUID userId, HouseholdName name) {
        transactions.execute(() -> {
            var household = find(spaceId);
            household.rename(userId, name);
            return household;
        });
    }

    public void changeDisplayName(UUID spaceId, UUID userId, DisplayName displayName) {
        transactions.execute(() -> {
            var member = members.findByUserIdAndSpaceId(userId, spaceId).orElseThrow(HouseholdNotFoundException::new);
            member.changeDisplayName(displayName);
            return member;
        });
    }

    private Space find(UUID spaceId) {
        return spaces.findById(spaceId).orElseThrow(HouseholdNotFoundException::new);
    }

    private SpaceAccess access(UUID userId, SpaceType type) {
        return spaces.findAccessibleBy(userId).stream()
                .filter(space -> space.type() == type)
                .findFirst()
                .orElseThrow(HouseholdNotFoundException::new);
    }
}
