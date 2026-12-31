package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryColour;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryIcon;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.StarterCategory;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CategoryService {

    private static final Comparator<Category> DISPLAY_ORDER = Comparator.comparing(Category::kind)
            .thenComparing(category -> category.starterKey() == StarterCategory.OTHER)
            .thenComparing(Category::starterKey, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Category::id);

    private final CategoryRepository categories;
    private final Households households;
    private final RetryingTransactions transactions;

    CategoryService(CategoryRepository categories, Households households, RetryingTransactions transactions) {
        this.categories = categories;
        this.households = households;
        this.transactions = transactions;
    }

    public List<Category> list(UUID spaceId) {
        var existing = categories.findBySpaceId(spaceId);
        var all = existing.isEmpty() ? createStarters(spaceId) : existing;
        return all.stream().sorted(DISPLAY_ORDER).toList();
    }

    public Category create(
            UUID spaceId, SaveId saveId, EntryKind kind, String name, CategoryIcon icon, CategoryColour colour) {
        BrokenRuleException.require(
                kind != EntryKind.INCOME || !households.isHousehold(spaceId), "finance.category.household_income");
        // A space counts as new while it has no categories, so the starter set must exist first.
        list(spaceId);
        return transactions.executeFindOrCreate(() -> {
            var saved = categories.findBySaveIdAndSpaceId(saveId.value(), spaceId);
            if (saved.isPresent()) {
                // The user may have corrected something before trying again.
                saved.get().change(name, icon, colour);
                return saved.get();
            }
            return categories.save(new Category(spaceId, saveId, kind, name, icon, colour));
        });
    }

    public Category change(UUID spaceId, UUID id, String name, CategoryIcon icon, CategoryColour colour) {
        return transactions.execute(() -> {
            var category = find(spaceId, id);
            category.change(name, icon, colour);
            return category;
        });
    }

    public void archive(UUID spaceId, UUID id) {
        transactions.execute(() -> {
            var category = find(spaceId, id);
            category.archive();
            return category;
        });
    }

    private Category find(UUID spaceId, UUID id) {
        return categories
                .findByIdAndSpaceId(id, spaceId)
                .orElseThrow(() -> new NotFoundException("finance.category.not_found"));
    }

    private List<Category> createStarters(UUID spaceId) {
        return transactions.executeFindOrCreate(() -> {
            var existing = categories.findBySpaceId(spaceId);
            if (!existing.isEmpty()) {
                return existing;
            }
            return categories.saveAll(
                    households.isHousehold(spaceId)
                            ? Category.startersForHousehold(spaceId)
                            : Category.startersFor(spaceId));
        });
    }
}
