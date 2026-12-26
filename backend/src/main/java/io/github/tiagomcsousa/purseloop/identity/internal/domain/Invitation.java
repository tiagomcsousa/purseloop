package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

/** Not {@code SpaceOwned}: the person who opens the link is not in the household yet, and finds it by its hash. */
@Entity
@Table(name = "household_invitation")
public class Invitation {

    private static final Duration VALIDITY = Duration.ofDays(7);

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(updatable = false)
    private UUID spaceId;

    @Column(updatable = false)
    private String secretHash;

    private Instant createdAt;
    private Instant expiresAt;
    private Instant usedAt;
    private Instant cancelledAt;

    protected Invitation() {}

    public Invitation(UUID spaceId, InvitationSecret secret) {
        this.spaceId = spaceId;
        this.secretHash = secret.hash();
        this.createdAt = Instant.now();
        this.expiresAt = createdAt.plus(VALIDITY);
    }

    /** Two people using one link both write to this row, so one of them fails and tries again (ADR-0013). */
    public void use() {
        requireOpen();
        this.usedAt = Instant.now();
    }

    public void cancel() {
        requireUnused();
        this.cancelledAt = Instant.now();
    }

    public void requireOpen() {
        requireUnused();
        if (cancelledAt != null) {
            throw new InvitationClosedException("identity.invitation.cancelled");
        }
        if (!Instant.now().isBefore(expiresAt)) {
            throw new InvitationClosedException("identity.invitation.expired");
        }
    }

    private void requireUnused() {
        if (usedAt != null) {
            throw new InvitationClosedException("identity.invitation.used");
        }
    }

    public UUID id() {
        return id;
    }

    public UUID spaceId() {
        return spaceId;
    }

    public Instant createdAt() {
        return createdAt;
    }

    public Instant expiresAt() {
        return expiresAt;
    }
}
