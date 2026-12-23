package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryColour;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryIcon;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.StarterCategory;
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
    private final RetryingTransactions transactions;

    CategoryService(CategoryRepository categories, RetryingTransactions transactions) {
        this.categories = categories;
        this.transactions = transactions;
    }

    public List<Category> list(UUID spaceId) {
        var existing = categories.findBySpaceId(spaceId);
        var all = existing.isEmpty() ? createStarters(spaceId) : existing;
        return all.stream().sorted(DISPLAY_ORDER).toList();
    }

    /** With a save ID that was already used, changes that category to the latest details instead of adding another. */
    public Category create(
            UUID spaceId, SaveId saveId, EntryKind kind, String name, CategoryIcon icon, CategoryColour colour) {
        // A space counts as new while it has no categories, so the starter set must exist first.
        list(spaceId);
        return transactions.executeFindOrCreate(() -> {
            var saved = categories.findBySaveIdAndSpaceId(saveId.value(), spaceId);
            if (saved.isPresent()) {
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
            return existing.isEmpty() ? categories.saveAll(Category.startersFor(spaceId)) : existing;
        });
    }
}
