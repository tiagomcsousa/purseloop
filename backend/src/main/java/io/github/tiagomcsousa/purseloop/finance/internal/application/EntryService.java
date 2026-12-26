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
import io.github.tiagomcsousa.purseloop.identity.Households;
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
    private final Households households;
    private final RetryingTransactions transactions;

    EntryService(
            EntryRepository entries,
            CategoryRepository categories,
            Households households,
            RetryingTransactions transactions) {
        this.entries = entries;
        this.categories = categories;
        this.households = households;
        this.transactions = transactions;
    }

    public EntryPage list(UUID spaceId, Period period, UUID categoryId, EntryCursor cursor, int size) {
        if (size < 1 || size > LARGEST_PAGE) {
            throw new BrokenRuleException("finance.entry.page_size_invalid");
        }
        return entries.findPage(spaceId, period, categoryId, cursor, size);
    }

    public Entry add(UUID spaceId, UUID userId, SaveId saveId, EntryDetails details) {
        return transactions.executeFindOrCreate(() -> {
            var category = category(spaceId, details.categoryId());
            var saved = entries.findBySaveIdAndSpaceId(saveId.value(), spaceId);
            if (saved.isPresent()) {
                // The user may have corrected something before trying again.
                change(saved.get(), details, category);
                return saved.get();
            }
            var members = households.memberIds(spaceId);
            return entries.save(
                    members.isEmpty()
                            ? Entry.personal(spaceId, saveId, details, category)
                            : Entry.ofHousehold(spaceId, saveId, userId, details, category, members));
        });
    }

    public Entry change(UUID spaceId, UUID id, EntryDetails details) {
        return transactions.execute(() -> {
            var entry = find(spaceId, id);
            change(entry, details, category(spaceId, details.categoryId()));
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

    private void change(Entry entry, EntryDetails details, Category category) {
        var members = households.memberIds(entry.spaceId());
        if (members.isEmpty()) {
            entry.change(details, category);
        } else {
            entry.changeInHousehold(details, category, members);
        }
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
