package io.github.tiagomcsousa.purseloop.finance.internal.domain;

import static io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind.EXPENSE;
import static io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind.INCOME;

import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
public class Category extends SpaceOwned {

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

    protected Category() {}

    private Category(
            UUID spaceId, EntryKind kind, StarterCategory starterKey, CategoryIcon icon, CategoryColour colour) {
        super(spaceId);
        this.kind = kind;
        this.starterKey = starterKey;
        this.icon = icon;
        this.colour = colour;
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

    public CategoryIcon icon() {
        return icon;
    }

    public CategoryColour colour() {
        return colour;
    }
}
