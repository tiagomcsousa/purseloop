package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import io.github.tiagomcsousa.purseloop.shared.Money;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
public class Entry extends SpaceOwned {

    private static final int MAX_COUNTERPARTY_LENGTH = 100;
    private static final int MAX_DESCRIPTION_LENGTH = 200;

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

    protected Entry() {}

    public Entry(UUID spaceId, EntryDetails details, Category category) {
        super(spaceId);
        change(details, category);
    }

    public void change(EntryDetails details, Category category) {
        require(category.kind() == details.kind(), "finance.entry.category_kind_mismatch");
        require(!category.isArchived() || category.id().equals(categoryId), "finance.entry.category_archived");
        this.kind = details.kind();
        this.money = details.money();
        this.date = details.date();
        this.categoryId = category.id();
        this.counterparty =
                text(details.counterparty(), MAX_COUNTERPARTY_LENGTH, "finance.entry.counterparty_too_long");
        this.description = text(details.description(), MAX_DESCRIPTION_LENGTH, "finance.entry.description_too_long");
    }

    private static String text(String value, int maxLength, String tooLongCode) {
        if (value == null) {
            return null;
        }
        // PostgreSQL cannot store the null character.
        var trimmed = value.replace("\0", "").strip();
        require(trimmed.length() <= maxLength, tooLongCode);
        return trimmed.isEmpty() ? null : trimmed;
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
}
