package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
public class Space {

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Enumerated(EnumType.STRING)
    private SpaceType type;

    private Instant createdAt;

    @ElementCollection
    @CollectionTable(name = "membership", joinColumns = @JoinColumn(name = "space_id"))
    private Set<Membership> memberships = new HashSet<>();

    protected Space() {}

    public static Space personalFor(UUID ownerId) {
        Objects.requireNonNull(ownerId, "ownerId");
        var space = new Space();
        space.type = SpaceType.PERSONAL;
        space.createdAt = Instant.now();
        space.memberships.add(new Membership(ownerId, Role.OWNER));
        return space;
    }

    public UUID id() {
        return id;
    }

    public SpaceType type() {
        return type;
    }

    public Set<Membership> memberships() {
        return Set.copyOf(memberships);
    }
}
