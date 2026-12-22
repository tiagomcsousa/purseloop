package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryRepository;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CategoryService {

    private static final Comparator<Category> DISPLAY_ORDER =
            Comparator.comparing(Category::kind).thenComparing(Category::starterKey);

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

    private List<Category> createStarters(UUID spaceId) {
        return transactions.executeFindOrCreate(() -> {
            var existing = categories.findBySpaceId(spaceId);
            return existing.isEmpty() ? categories.saveAll(Category.startersFor(spaceId)) : existing;
        });
    }
}
