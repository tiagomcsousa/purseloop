package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import java.time.Instant;
import java.util.Comparator;
import java.util.Currency;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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

    // Only for conflicts, see pinMembers().
    private Instant changedAt;

    /** Only households have one. */
    private String name;

    @ElementCollection
    @CollectionTable(name = "membership", joinColumns = @JoinColumn(name = "space_id"))
    private Set<Membership> memberships = new HashSet<>();

    /** Their display names, for the expenses that still mention them. */
    @ElementCollection
    @CollectionTable(name = "former_member", joinColumns = @JoinColumn(name = "space_id"))
    @MapKeyColumn(name = "user_id")
    @Column(name = "display_name")
    private Map<UUID, String> formerMembers = new HashMap<>();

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
        formerMembers.remove(userId);
    }

    /** Before a member leaves, the owner changes, or something is saved that is only right for the current members. */
    public void pinMembers() {
        requireHousehold();
        this.changedAt = Instant.now();
    }

    public void requireMember(UUID userId) {
        if (!isMember(userId)) {
            throw new SpaceNotFoundException();
        }
    }

    /** The last member can only leave if they know that this closes the household. */
    public void requireCanRemove(UUID removedBy, UUID userId, boolean mayClose) {
        requireHousehold();
        requireMember(removedBy);
        if (!removedBy.equals(userId)) {
            requireOwner(removedBy);
        }
        requireInHousehold(userId);
        if (isOwner(userId)) {
            require(memberships.size() == 1, "identity.household.owner_cannot_leave");
            require(mayClose, "identity.household.last_member");
        }
    }

    public void removeMember(UUID removedBy, UUID userId, String displayName, boolean mayClose) {
        requireCanRemove(removedBy, userId, mayClose);
        pinMembers();
        memberships.removeIf(membership -> membership.userId().equals(userId));
        if (isClosed()) {
            // Nobody can read them any more.
            formerMembers.clear();
        } else {
            formerMembers.put(userId, displayName);
        }
    }

    /** For good: without members, nobody can invite anyone. */
    public boolean isClosed() {
        return isHousehold() && memberships.isEmpty();
    }

    public void changeOwner(UUID changedBy, UUID newOwnerId) {
        pinMembers();
        requireMember(changedBy);
        requireOwner(changedBy);
        requireInHousehold(newOwnerId);
        memberships.remove(new Membership(changedBy, Role.OWNER));
        memberships.add(new Membership(changedBy, Role.MEMBER));
        memberships.remove(new Membership(newOwnerId, Role.MEMBER));
        memberships.add(new Membership(newOwnerId, Role.OWNER));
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
        if (!isHousehold()) {
            throw new HouseholdNotFoundException();
        }
    }

    private void requireOwner(UUID userId) {
        if (!isOwner(userId)) {
            throw new OwnerOnlyException();
        }
    }

    private void requireInHousehold(UUID userId) {
        if (!isMember(userId)) {
            throw new NotFoundException("identity.household.member_not_found");
        }
    }

    private boolean isOwner(UUID userId) {
        return memberships.contains(new Membership(userId, Role.OWNER));
    }

    private boolean isMember(UUID userId) {
        return memberships.stream().anyMatch(membership -> membership.userId().equals(userId));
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

    public List<FormerMemberView> formerMembers() {
        requireHousehold();
        return formerMembers.entrySet().stream()
                .map(former -> new FormerMemberView(former.getKey(), former.getValue()))
                .sorted(Comparator.comparing(FormerMemberView::userId))
                .toList();
    }

    public boolean isHousehold() {
        return type == SpaceType.HOUSEHOLD;
    }
}
