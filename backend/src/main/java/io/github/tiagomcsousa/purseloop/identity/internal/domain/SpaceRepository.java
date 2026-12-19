package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface SpaceRepository extends Repository<Space, UUID> {

    Space save(Space space);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess(s.id, s.type, m.role)
            from Space s join s.memberships m
            where m.userId = :userId
            order by s.createdAt, s.id
            """)
    List<SpaceAccess> findAccessibleBy(UUID userId);
}
