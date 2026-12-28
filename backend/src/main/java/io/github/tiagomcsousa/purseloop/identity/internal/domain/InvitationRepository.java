package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface InvitationRepository extends Repository<Invitation, UUID> {

    Invitation save(Invitation invitation);

    void delete(Invitation invitation);

    List<Invitation> findBySpaceId(UUID spaceId);

    Optional<Invitation> findBySecretHash(String secretHash);

    Optional<Invitation> findByIdAndSpaceId(UUID id, UUID spaceId);

    @Query("""
            select i from Invitation i
            where i.spaceId = :spaceId and i.usedAt is null and i.cancelledAt is null and i.expiresAt > :now
            order by i.createdAt, i.id
            """)
    List<Invitation> findOpen(UUID spaceId, Instant now);
}
