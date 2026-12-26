package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryCursor;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryDetails;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryPage;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class EntryService {

    private static final int LARGEST_PAGE = 500;

    private final EntryRepository entries;
    private final CategoryRepository categories;
    private final RetryingTransactions transactions;

    EntryService(EntryRepository entries, CategoryRepository categories, RetryingTransactions transactions) {
        this.entries = entries;
        this.categories = categories;
        this.transactions = transactions;
    }

    public EntryPage list(UUID spaceId, Period period, UUID categoryId, EntryCursor cursor, int size) {
        if (size < 1 || size > LARGEST_PAGE) {
            throw new BrokenRuleException("finance.entry.page_size_invalid");
        }
        return entries.findPage(spaceId, period, categoryId, cursor, size);
    }

    public Entry add(UUID spaceId, SaveId saveId, EntryDetails details) {
        return transactions.executeFindOrCreate(() -> {
            var category = category(spaceId, details.categoryId());
            var saved = entries.findBySaveIdAndSpaceId(saveId.value(), spaceId);
            if (saved.isPresent()) {
                // The user may have corrected something before trying again.
                saved.get().change(details, category);
                return saved.get();
            }
            return entries.save(new Entry(spaceId, saveId, details, category));
        });
    }

    public Entry change(UUID spaceId, UUID id, EntryDetails details) {
        return transactions.execute(() -> {
            var entry = find(spaceId, id);
            entry.change(details, category(spaceId, details.categoryId()));
            return entry;
        });
    }

    public void delete(UUID spaceId, UUID id) {
        transactions.execute(() -> {
            var entry = find(spaceId, id);
            entries.delete(entry);
            return entry;
        });
    }

    private Entry find(UUID spaceId, UUID id) {
        return entries.findByIdAndSpaceId(id, spaceId)
                .orElseThrow(() -> new NotFoundException("finance.entry.not_found"));
    }

    private Category category(UUID spaceId, UUID categoryId) {
        return categories
                .findByIdAndSpaceId(categoryId, spaceId)
                .orElseThrow(() -> new NotFoundException("finance.category.not_found"));
    }
}
