package io.github.tiagomcsousa.purseloop.identity;

import jakarta.persistence.MappedSuperclass;
import java.util.UUID;
import org.hibernate.annotations.Filter;
import org.hibernate.annotations.FilterDef;
import org.hibernate.annotations.ParamDef;

/**
 * Base class of what users can always read about themselves, whatever spaces they are in (ADR-0018). Hibernate adds the
 * filter to every query and load by ID, so data of other users is never found. The table or subselect of the
 * entity must have a {@code user_id}.
 */
@MappedSuperclass
@FilterDef(
        name = UserOwned.FILTER,
        defaultCondition = "user_id = :userId",
        parameters = @ParamDef(name = "userId", type = UUID.class, resolver = CurrentUserId.class),
        autoEnabled = true,
        applyToLoadByKey = true)
@Filter(name = UserOwned.FILTER)
public abstract class UserOwned {

    static final String FILTER = "currentUser";

    private UUID userId;

    protected UserOwned() {}
}
