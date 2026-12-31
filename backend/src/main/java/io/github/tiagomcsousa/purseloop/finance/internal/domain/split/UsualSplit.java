package io.github.tiagomcsousa.purseloop.finance.internal.domain.split;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.hibernate.annotations.UuidGenerator;

/** Fills in new expenses. It only counts while the household has the members it was set for. */
@Entity
public class UsualSplit extends SpaceOwned {

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Enumerated(EnumType.STRING)
    private SplitMethod method;

    // Written with every change, for the same reason as in Entry.
    private Instant changedAt;

    // Set when a member left. The known members alone would bring it back when someone joins and leaves, or comes back.
    private Instant resetAt;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "usual_split_member", joinColumns = @JoinColumn(name = "usual_split_id"))
    @MapKeyColumn(name = "user_id")
    private Map<UUID, UsualSplitMember> members = new HashMap<>();

    protected UsualSplit() {}

    public UsualSplit(UUID spaceId) {
        super(spaceId);
    }

    /**
     * The known members are those the user saw. If someone joined in the meantime, this split must not leave them out
     * unnoticed, so it does not count.
     */
    public void change(Split split, Set<UUID> knownMembers, List<UUID> currentMembers) {
        require(split.method() != SplitMethod.EXACT, "finance.usual_split.exact_amounts");
        require(
                knownMembers.containsAll(split.memberIds()) && currentMembers.containsAll(knownMembers),
                "finance.entry.split_not_member");
        this.method = split.method();
        this.changedAt = Instant.now();
        this.resetAt = null;
        members.keySet().retainAll(knownMembers);
        knownMembers.forEach(member -> members.put(
                member,
                new UsualSplitMember(
                        spaceId(),
                        split.memberIds().contains(member),
                        split.percentages().get(member))));
    }

    /** For good, until a member sets it again. */
    public void reset() {
        if (!wasEqualForAll()) {
            this.resetAt = Instant.now();
        }
    }

    public Split splitFor(List<UUID> currentMembers) {
        if (!isSetFor(currentMembers)) {
            return Split.equally(Set.copyOf(currentMembers));
        }
        return method == SplitMethod.PERCENTAGE ? Split.byPercentages(percentages()) : Split.equally(inSplit());
    }

    /** Going from equal to equal is nothing to tell the members about. */
    public boolean wasResetFor(List<UUID> currentMembers) {
        return !isSetFor(currentMembers) && !wasEqualForAll();
    }

    private boolean wasEqualForAll() {
        return method == SplitMethod.EQUAL && inSplit().equals(members.keySet());
    }

    private boolean isSetFor(List<UUID> currentMembers) {
        return resetAt == null && members.keySet().equals(new HashSet<>(currentMembers));
    }

    private Set<UUID> inSplit() {
        return members.entrySet().stream()
                .filter(member -> member.getValue().inSplit())
                .map(Map.Entry::getKey)
                .collect(Collectors.toUnmodifiableSet());
    }

    private Map<UUID, BigDecimal> percentages() {
        return members.entrySet().stream()
                .filter(member -> member.getValue().inSplit())
                .collect(Collectors.toUnmodifiableMap(
                        Map.Entry::getKey, member -> member.getValue().percentage()));
    }
}
