package io.github.tiagomcsousa.purseloop.finance.internal.domain.category;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.Repository;

public interface CategoryRepository extends Repository<Category, UUID> {

    List<Category> findBySpaceId(UUID spaceId);

    Optional<Category> findByIdAndSpaceId(UUID id, UUID spaceId);

    Optional<Category> findBySaveIdAndSpaceId(UUID saveId, UUID spaceId);

    Category save(Category category);

    List<Category> saveAll(Iterable<Category> categories);
}
