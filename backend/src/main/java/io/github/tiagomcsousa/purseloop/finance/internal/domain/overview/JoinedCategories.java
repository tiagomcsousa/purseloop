package io.github.tiagomcsousa.purseloop.finance.internal.domain.overview;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.HouseholdCategory;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.StarterCategory;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.CategoryTotal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Joins the built-in categories of a household with the user's own by starter key, whatever either was renamed to. A
 * category that the household created stays separate.
 */
public record JoinedCategories(Map<StarterCategory, UUID> ownIds) {

    /** Archived categories are included, because old entries keep them. */
    public static JoinedCategories with(List<Category> ownCategories) {
        return new JoinedCategories(ownCategories.stream()
                .filter(category -> category.kind() == EntryKind.EXPENSE && category.starterKey() != null)
                .collect(Collectors.toMap(Category::starterKey, Category::id)));
    }

    public PersonalShare join(OwnShare share) {
        return new PersonalShare(share, idFor(share.category()), separate(share.category()));
    }

    public CategoryTotal join(ShareTotal total) {
        return new CategoryTotal(
                EntryKind.EXPENSE,
                idFor(total.category()),
                total.currency(),
                total.amount(),
                separate(total.category()));
    }

    private UUID idFor(HouseholdCategory category) {
        return category.isSeparate() ? category.id() : ownIds.get(category.starterKey());
    }

    private static HouseholdCategory separate(HouseholdCategory category) {
        return category.isSeparate() ? category : null;
    }
}
