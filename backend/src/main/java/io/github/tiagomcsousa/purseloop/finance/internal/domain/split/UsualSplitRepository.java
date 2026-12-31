package io.github.tiagomcsousa.purseloop.finance.internal.domain.split;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.Repository;

public interface UsualSplitRepository extends Repository<UsualSplit, UUID> {

    Optional<UsualSplit> findBySpaceId(UUID spaceId);

    UsualSplit save(UsualSplit usualSplit);
}
