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
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SharedAccountRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.TransferRepository;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;

@Service
public class EntryService {

    private static final int LARGEST_PAGE = 500;

    private final EntryRepository entries;
    private final TransferRepository transfers;
    private final CategoryRepository categories;
    private final SharedAccountRepository sharedAccounts;
    private final Households households;
    private final RetryingTransactions transactions;

    EntryService(
            EntryRepository entries,
            TransferRepository transfers,
            CategoryRepository categories,
            SharedAccountRepository sharedAccounts,
            Households households,
            RetryingTransactions transactions) {
        this.entries = entries;
        this.transfers = transfers;
        this.categories = categories;
        this.sharedAccounts = sharedAccounts;
        this.households = households;
        this.transactions = transactions;
    }

    public EntryPage list(UUID spaceId, Period period, UUID categoryId, EntryCursor cursor, int size) {
        if (size < 1 || size > LARGEST_PAGE) {
            throw new BrokenRuleException("finance.entry.page_size_invalid");
        }
        var after = cursor == null ? EntryCursor.startOf(period) : cursor;
        var limit = Limit.of(size + 1);
        return EntryPage.firstOf(
                entries.findAfter(
                        spaceId, period.firstDay(), period.lastDay(), categoryId, after.date(), after.id(), limit),
                categoryId != null
                        ? List.of()
                        : transfers.findAfter(
                                spaceId, period.firstDay(), period.lastDay(), after.date(), after.id(), limit),
                size);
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
            if (members.isEmpty()) {
                return entries.save(Entry.personal(spaceId, saveId, details, category));
            }
            if (details.paidFromSharedAccount()) sharedAccounts.use(spaceId);
            return entries.save(Entry.ofHousehold(spaceId, saveId, userId, details, category, members));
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
            if (entry.isPaidFromSharedAccount()) sharedAccounts.use(spaceId);
            entries.delete(entry);
            return entry;
        });
    }

    private void change(Entry entry, EntryDetails details, Category category) {
        var members = households.memberIds(entry.spaceId());
        if (members.isEmpty()) {
            entry.change(details, category);
        } else {
            if (entry.isPaidFromSharedAccount() || details.paidFromSharedAccount()) {
                sharedAccounts.use(entry.spaceId());
            }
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
