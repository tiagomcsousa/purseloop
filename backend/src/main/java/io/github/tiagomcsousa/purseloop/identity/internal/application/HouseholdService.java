package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.DisplayName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.FormerMemberView;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMember;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdMemberRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdNotFoundException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.MemberView;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Space;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceType;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class HouseholdService implements Households {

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
        return accessOf(userId);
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

    @Transactional(readOnly = true)
    public List<MemberView> members(UUID spaceId) {
        var found = members.findMembersOf(spaceId);
        if (found.isEmpty()) {
            throw new HouseholdNotFoundException();
        }
        return found;
    }

    @Override
    @Transactional(readOnly = true)
    public List<UUID> memberIds(UUID spaceId) {
        return members.findMembersOf(spaceId).stream().map(MemberView::userId).toList();
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public List<UUID> memberIdsForChange(UUID spaceId, UUID userId) {
        var household = spaces.findById(spaceId).filter(Space::isHousehold);
        if (household.isEmpty()) {
            return List.of();
        }
        household.get().pinMembers();
        household.get().requireMember(userId);
        return memberIds(spaceId);
    }

    @Transactional(readOnly = true)
    public List<FormerMemberView> formerMembers(UUID spaceId) {
        return find(spaceId).formerMembers();
    }

    @Override
    @Transactional(readOnly = true)
    public void requireOwner(UUID spaceId, UUID userId) {
        find(spaceId).requireHouseholdOwner(userId);
    }

    SpaceAccess accessOf(UUID userId) {
        return access(userId, SpaceType.HOUSEHOLD);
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
