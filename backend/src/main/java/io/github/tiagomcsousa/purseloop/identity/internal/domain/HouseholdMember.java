package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Transient;
import java.util.UUID;
import org.springframework.data.domain.Persistable;

/** What a user is in their household. The user is the ID, because they have at most one. */
@Entity
public class HouseholdMember implements Persistable<UUID> {

    @Id
    private UUID userId;

    @Column(updatable = false)
    private UUID spaceId;

    private String displayName;

    @Transient
    private boolean isNew;

    protected HouseholdMember() {}

    public HouseholdMember(UUID userId, UUID spaceId, DisplayName displayName) {
        this.userId = userId;
        this.spaceId = spaceId;
        this.isNew = true;
        changeDisplayName(displayName);
    }

    public void changeDisplayName(DisplayName displayName) {
        this.displayName = displayName.value();
    }

    public UUID spaceId() {
        return spaceId;
    }

    @Override
    public UUID getId() {
        return userId;
    }

    /** Otherwise saving a second household would overwrite the first instead of failing. */
    @Override
    public boolean isNew() {
        return isNew;
    }
}
