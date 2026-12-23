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
import java.util.Currency;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

@Entity
public class Space {

    static final Currency INITIAL_CURRENCY = Currency.getInstance("EUR");

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Enumerated(EnumType.STRING)
    private SpaceType type;

    private Instant createdAt;

    // Missing in spaces from before this setting: Aurora DSQL cannot add a NOT NULL column to an existing table.
    @JdbcTypeCode(SqlTypes.CHAR)
    private Currency defaultCurrency;

    @ElementCollection
    @CollectionTable(name = "membership", joinColumns = @JoinColumn(name = "space_id"))
    private Set<Membership> memberships = new HashSet<>();

    protected Space() {}

    public static Space personalFor(UUID ownerId) {
        Objects.requireNonNull(ownerId, "ownerId");
        var space = new Space();
        space.type = SpaceType.PERSONAL;
        space.createdAt = Instant.now();
        space.defaultCurrency = INITIAL_CURRENCY;
        space.memberships.add(new Membership(ownerId, Role.OWNER));
        return space;
    }

    public void changeDefaultCurrency(UUID userId, Currency currency) {
        if (!memberships.contains(new Membership(userId, Role.OWNER))) {
            throw new OwnerOnlyException();
        }
        this.defaultCurrency = Objects.requireNonNull(currency, "currency");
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
