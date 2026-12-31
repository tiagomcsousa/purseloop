package io.github.tiagomcsousa.purseloop.finance.internal.domain.category;

import static io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind.EXPENSE;
import static io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind.INCOME;
import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import io.github.tiagomcsousa.purseloop.shared.Text;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
public class Category extends SpaceOwned {

    private static final int MAX_NAME_LENGTH = 30;

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Enumerated(EnumType.STRING)
    private EntryKind kind;

    @Enumerated(EnumType.STRING)
    private StarterCategory starterKey;

    @Enumerated(EnumType.STRING)
    private CategoryIcon icon;

    @Enumerated(EnumType.STRING)
    private CategoryColour colour;

    private String name;

    private Instant archivedAt;

    private UUID saveId;

    protected Category() {}

    private Category(
            UUID spaceId, EntryKind kind, StarterCategory starterKey, CategoryIcon icon, CategoryColour colour) {
        super(spaceId);
        this.kind = kind;
        this.starterKey = starterKey;
        this.icon = icon;
        this.colour = colour;
    }

    public Category(
            UUID spaceId, SaveId saveId, EntryKind kind, String name, CategoryIcon icon, CategoryColour colour) {
        super(spaceId);
        this.saveId = saveId.value();
        require(kind != null, "finance.category.kind_missing");
        this.kind = kind;
        change(name, icon, colour);
    }

    /** A starter category without a name shows the translation of its key. */
    public void change(String name, CategoryIcon icon, CategoryColour colour) {
        var trimmed = Text.trimmed(name);
        require(trimmed != null || starterKey != null, "finance.category.name_missing");
        require(trimmed == null || trimmed.length() <= MAX_NAME_LENGTH, "finance.category.name_too_long");
        require(icon != null, "finance.category.icon_missing");
        require(colour != null, "finance.category.colour_missing");
        this.name = trimmed;
        this.icon = icon;
        this.colour = colour;
    }

    public void archive() {
        require(starterKey != StarterCategory.OTHER, "finance.category.other_cannot_be_archived");
        if (archivedAt == null) {
            archivedAt = Instant.now();
        }
    }

    public boolean isArchived() {
        return archivedAt != null;
    }

    /** A household records no incomes. */
    public static List<Category> startersForHousehold(UUID spaceId) {
        return startersFor(spaceId).stream()
                .filter(category -> category.kind == EXPENSE)
                .toList();
    }

    public static List<Category> startersFor(UUID spaceId) {
        return List.of(
                new Category(spaceId, EXPENSE, StarterCategory.HOUSING, CategoryIcon.HOME, CategoryColour.BLUE),
                new Category(
                        spaceId, EXPENSE, StarterCategory.EATING_OUT, CategoryIcon.RESTAURANT, CategoryColour.ORANGE),
                new Category(spaceId, EXPENSE, StarterCategory.GROCERIES, CategoryIcon.CART, CategoryColour.AQUA),
                new Category(spaceId, EXPENSE, StarterCategory.BILLS, CategoryIcon.BOLT, CategoryColour.YELLOW),
                new Category(spaceId, EXPENSE, StarterCategory.LEISURE, CategoryIcon.GAMEPAD, CategoryColour.MAGENTA),
                new Category(spaceId, EXPENSE, StarterCategory.HEALTH, CategoryIcon.MEDKIT, CategoryColour.GREEN),
                new Category(spaceId, EXPENSE, StarterCategory.TRANSPORT, CategoryIcon.BUS, CategoryColour.VIOLET),
                new Category(spaceId, EXPENSE, StarterCategory.OTHER, CategoryIcon.DOTS, CategoryColour.GREY),
                new Category(spaceId, INCOME, StarterCategory.SALARY, CategoryIcon.CASH, CategoryColour.GREEN),
                new Category(spaceId, INCOME, StarterCategory.FREELANCE, CategoryIcon.BRIEFCASE, CategoryColour.BLUE),
                new Category(spaceId, INCOME, StarterCategory.GIFTS, CategoryIcon.GIFT, CategoryColour.MAGENTA),
                new Category(spaceId, INCOME, StarterCategory.OTHER, CategoryIcon.DOTS, CategoryColour.GREY));
    }

    public UUID id() {
        return id;
    }

    public EntryKind kind() {
        return kind;
    }

    public StarterCategory starterKey() {
        return starterKey;
    }

    public String name() {
        return name;
    }

    public CategoryIcon icon() {
        return icon;
    }

    public CategoryColour colour() {
        return colour;
    }
}
