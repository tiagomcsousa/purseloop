package io.github.tiagomcsousa.purseloop.identity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.Filter;
import org.hibernate.annotations.FilterDef;
import org.hibernate.annotations.ParamDef;

/**
 * Base class of every entity owned by a space. Hibernate adds the filter to every query and load by ID, so data of
 * other users' spaces is never found (ADR-0003). Native SQL is not filtered, so do not use it for these tables.
 */
@MappedSuperclass
@FilterDef(
        name = SpaceOwned.FILTER,
        defaultCondition = "space_id in (:spaceIds)",
        parameters = @ParamDef(name = "spaceIds", type = UUID.class, resolver = CurrentSpaceIds.class),
        autoEnabled = true,
        applyToLoadByKey = true)
@Filter(name = SpaceOwned.FILTER)
public abstract class SpaceOwned {

    static final String FILTER = "currentUserSpaces";

    @Column(updatable = false)
    private UUID spaceId;

    protected SpaceOwned() {}

    protected SpaceOwned(UUID spaceId) {
        this.spaceId = Objects.requireNonNull(spaceId, "spaceId");
    }

    public UUID spaceId() {
        return spaceId;
    }
}
