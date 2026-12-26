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

    /** Only households have one. */
    private String name;

    @ElementCollection
    @CollectionTable(name = "membership", joinColumns = @JoinColumn(name = "space_id"))
    private Set<Membership> memberships = new HashSet<>();

    protected Space() {}

    private Space(SpaceType type, UUID ownerId, Currency defaultCurrency) {
        this.type = type;
        this.createdAt = Instant.now();
        this.defaultCurrency = Objects.requireNonNull(defaultCurrency, "defaultCurrency");
        this.memberships.add(new Membership(Objects.requireNonNull(ownerId, "ownerId"), Role.OWNER));
    }

    public static Space personalFor(UUID ownerId) {
        return new Space(SpaceType.PERSONAL, ownerId, INITIAL_CURRENCY);
    }

    public static Space householdOf(UUID ownerId, HouseholdName name, Currency defaultCurrency) {
        var space = new Space(SpaceType.HOUSEHOLD, ownerId, defaultCurrency);
        space.name = name.value();
        return space;
    }

    public void rename(UUID userId, HouseholdName name) {
        requireHouseholdOwner(userId);
        this.name = name.value();
    }

    public void addMember(UUID userId) {
        requireHousehold();
        memberships.add(new Membership(userId, Role.MEMBER));
    }

    public void changeDefaultCurrency(UUID userId, Currency currency) {
        requireOwner(userId);
        this.defaultCurrency = Objects.requireNonNull(currency, "currency");
    }

    public void requireHouseholdOwner(UUID userId) {
        requireHousehold();
        requireOwner(userId);
    }

    private void requireHousehold() {
        if (type != SpaceType.HOUSEHOLD) {
            throw new HouseholdNotFoundException();
        }
    }

    private void requireOwner(UUID userId) {
        if (!memberships.contains(new Membership(userId, Role.OWNER))) {
            throw new OwnerOnlyException();
        }
    }

    public UUID id() {
        return id;
    }

    public SpaceType type() {
        return type;
    }

    public String name() {
        return name;
    }

    public Set<Membership> memberships() {
        return Set.copyOf(memberships);
    }
}
