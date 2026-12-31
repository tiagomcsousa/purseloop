package io.github.tiagomcsousa.purseloop.finance.internal.domain.entry;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.SplitMethod;
import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import io.github.tiagomcsousa.purseloop.shared.Money;
import io.github.tiagomcsousa.purseloop.shared.Text;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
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
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.UuidGenerator;

@Entity
public class Entry extends SpaceOwned {

    private static final int MAX_COUNTERPARTY_LENGTH = 100;
    private static final int MAX_DESCRIPTION_LENGTH = 200;
    private static final int SHARES_LOADED_AT_ONCE = 500;

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Enumerated(EnumType.STRING)
    private EntryKind kind;

    @Embedded
    private Money money;

    @Column(name = "entry_date")
    private LocalDate date;

    private UUID categoryId;

    private String counterparty;

    private String description;

    private UUID saveId;

    // Written with every change: changes to the shares alone would not conflict with other changes to this row.
    private Instant changedAt;

    // Missing in a personal entry, and in a household expense paid from the shared account.
    private UUID payerId;

    @Column(updatable = false)
    private UUID addedBy;

    @Enumerated(EnumType.STRING)
    private SplitMethod splitMethod;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "entry_share", joinColumns = @JoinColumn(name = "entry_id"))
    @MapKeyColumn(name = "user_id")
    @BatchSize(size = SHARES_LOADED_AT_ONCE)
    private Map<UUID, EntryShare> shares = new HashMap<>();

    protected Entry() {}

    private Entry(UUID spaceId, SaveId saveId) {
        super(spaceId);
        this.saveId = saveId.value();
    }

    public static Entry personal(UUID spaceId, SaveId saveId, EntryDetails details, Category category) {
        var entry = new Entry(spaceId, saveId);
        entry.change(details, category);
        return entry;
    }

    public static Entry ofHousehold(
            UUID spaceId, SaveId saveId, UUID addedBy, EntryDetails details, Category category, List<UUID> members) {
        var entry = new Entry(spaceId, saveId);
        entry.addedBy = addedBy;
        entry.changeInHousehold(details, category, members);
        return entry;
    }

    public void change(EntryDetails details, Category category) {
        require(
                details.payerId() == null && !details.paidFromSharedAccount() && details.split() == null,
                "finance.entry.split_not_in_household");
        changeDetails(details, category);
    }

    /** The members are all those of the household, in the order they joined. */
    public void changeInHousehold(EntryDetails details, Category category, List<UUID> members) {
        require(details.kind() == EntryKind.EXPENSE, "finance.entry.household_income");
        if (details.paidFromSharedAccount()) {
            require(details.payerId() == null, "finance.entry.payer_ambiguous");
        } else {
            require(details.payerId() != null, "finance.entry.payer_missing");
            require(members.contains(details.payerId()), "finance.entry.payer_not_member");
        }
        require(details.split() != null, "finance.entry.split_missing");
        var newShares = details.split().sharesOf(details.money(), details.payerId(), members);
        changeDetails(details, category);
        this.payerId = details.payerId();
        this.splitMethod = details.split().method();
        var percentages = details.split().percentages();
        shares.keySet().retainAll(newShares.keySet());
        newShares.forEach(
                (member, amount) -> shares.put(member, new EntryShare(spaceId(), amount, percentages.get(member))));
    }

    /** A payer or someone with a share has left the household. The members are the current ones. */
    public boolean isLocked(Collection<UUID> members) {
        return splitMethod != null
                && ((payerId != null && !members.contains(payerId)) || !members.containsAll(shares.keySet()));
    }

    /** Otherwise the position of whoever left would no longer be zero. */
    public void requireUnlocked(Collection<UUID> members) {
        require(!isLocked(members), "finance.entry.locked");
    }

    private void changeDetails(EntryDetails details, Category category) {
        require(category.kind() == details.kind(), "finance.entry.category_kind_mismatch");
        require(!category.isArchived() || category.id().equals(categoryId), "finance.entry.category_archived");
        this.changedAt = Instant.now();
        this.kind = details.kind();
        this.money = details.money();
        this.date = details.date();
        this.categoryId = category.id();
        this.counterparty =
                text(details.counterparty(), MAX_COUNTERPARTY_LENGTH, "finance.entry.counterparty_too_long");
        this.description = text(details.description(), MAX_DESCRIPTION_LENGTH, "finance.entry.description_too_long");
    }

    private static String text(String value, int maxLength, String tooLongCode) {
        var trimmed = Text.trimmed(value);
        require(trimmed == null || trimmed.length() <= maxLength, tooLongCode);
        return trimmed;
    }

    public UUID id() {
        return id;
    }

    public EntryKind kind() {
        return kind;
    }

    public Money money() {
        return money;
    }

    public LocalDate date() {
        return date;
    }

    public UUID categoryId() {
        return categoryId;
    }

    public String counterparty() {
        return counterparty;
    }

    public String description() {
        return description;
    }

    public UUID payerId() {
        return payerId;
    }

    public boolean isPaidFromSharedAccount() {
        return splitMethod != null && payerId == null;
    }

    public UUID addedBy() {
        return addedBy;
    }

    public SplitMethod splitMethod() {
        return splitMethod;
    }

    public Map<UUID, Money> shares() {
        return shares.entrySet().stream()
                .collect(Collectors.toUnmodifiableMap(
                        Map.Entry::getKey, share -> new Money(share.getValue().amount(), money.currency())));
    }

    /** Empty unless the split is by percentages. */
    public Map<UUID, BigDecimal> percentages() {
        return shares.entrySet().stream()
                .filter(share -> share.getValue().percentage() != null)
                .collect(Collectors.toUnmodifiableMap(
                        Map.Entry::getKey, share -> share.getValue().percentage()));
    }
}
