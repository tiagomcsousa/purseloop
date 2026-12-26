package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.Repository;

public interface HouseholdMemberRepository extends Repository<HouseholdMember, UUID> {

    HouseholdMember save(HouseholdMember member);

    Optional<HouseholdMember> findByUserId(UUID userId);

    Optional<HouseholdMember> findByUserIdAndSpaceId(UUID userId, UUID spaceId);
}
