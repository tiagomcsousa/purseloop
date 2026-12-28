package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface HouseholdMemberRepository extends Repository<HouseholdMember, UUID> {

    HouseholdMember save(HouseholdMember member);

    void delete(HouseholdMember member);

    Optional<HouseholdMember> findByUserId(UUID userId);

    Optional<HouseholdMember> findByUserIdAndSpaceId(UUID userId, UUID spaceId);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.identity.internal.domain.MemberView(h.userId, h.displayName, m.role)
            from HouseholdMember h join Space s on s.id = h.spaceId join s.memberships m
            where h.spaceId = :spaceId and m.userId = h.userId
            order by h.joinedAt nulls first, h.userId
            """)
    List<MemberView> findMembersOf(UUID spaceId);
}
