package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Transient;
import java.time.Instant;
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

    // Missing in members from before invitations: Aurora DSQL cannot add a NOT NULL column to an existing table.
    @Column(updatable = false)
    private Instant joinedAt;

    @Transient
    private boolean isNew;

    protected HouseholdMember() {}

    public HouseholdMember(UUID userId, UUID spaceId, DisplayName displayName) {
        this.userId = userId;
        this.spaceId = spaceId;
        this.joinedAt = Instant.now();
        this.isNew = true;
        changeDisplayName(displayName);
    }

    public void changeDisplayName(DisplayName displayName) {
        this.displayName = displayName.value();
    }

    public String displayName() {
        return displayName;
    }

    public boolean isIn(UUID householdId) {
        return spaceId.equals(householdId);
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
