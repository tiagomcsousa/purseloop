package io.github.tiagomcsousa.purseloop.finance.internal.application;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryDetails;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.SharedAccountRepository;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.NotFoundException;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class EntryService {

    private final EntryRepository entries;
    private final CategoryRepository categories;
    private final SharedAccountRepository sharedAccounts;
    private final Households households;
    private final RetryingTransactions transactions;

    EntryService(
            EntryRepository entries,
            CategoryRepository categories,
            SharedAccountRepository sharedAccounts,
            Households households,
            RetryingTransactions transactions) {
        this.entries = entries;
        this.categories = categories;
        this.sharedAccounts = sharedAccounts;
        this.households = households;
        this.transactions = transactions;
    }

    public Entry get(UUID spaceId, UUID id) {
        return find(spaceId, id);
    }

    public boolean isLocked(Entry entry) {
        return entry.isLocked(households.memberIds(entry.spaceId()));
    }

    public Entry add(UUID spaceId, UUID userId, SaveId saveId, EntryDetails details) {
        return transactions.executeFindOrCreate(() -> findOrAdd(spaceId, userId, saveId, details));
    }

    /** In one transaction, so that the expense is never in both spaces or in neither. */
    public Entry moveToHousehold(
            UUID householdId, UUID userId, UUID personalEntryId, SaveId saveId, EntryDetails details) {
        return transactions.executeFindOrCreate(() -> {
            require(households.isHousehold(householdId), "finance.entry.move_not_to_household");
            var personal = entries.findById(personalEntryId).filter(entry -> !households.isHousehold(entry.spaceId()));
            var hasMoved =
                    entries.findBySaveIdAndSpaceId(saveId.value(), householdId).isPresent();
            if (personal.isEmpty() && !hasMoved) {
                throw entryNotFound();
            }
            personal.ifPresent(entries::delete);
            return findOrAdd(householdId, userId, saveId, details);
        });
    }

    private Entry findOrAdd(UUID spaceId, UUID userId, SaveId saveId, EntryDetails details) {
        var members = households.memberIdsForChange(spaceId, userId);
        var category = category(spaceId, details.categoryId());
        var saved = entries.findBySaveIdAndSpaceId(saveId.value(), spaceId);
        if (saved.isPresent()) {
            // The user may have corrected something before trying again.
            change(saved.get(), details, category, members);
            return saved.get();
        }
        if (members.isEmpty()) {
            return entries.save(Entry.personal(spaceId, saveId, details, category));
        }
        if (details.paidFromSharedAccount()) sharedAccounts.use(spaceId);
        return entries.save(Entry.ofHousehold(spaceId, saveId, userId, details, category, members));
    }

    public Entry change(UUID spaceId, UUID userId, UUID id, EntryDetails details) {
        return transactions.execute(() -> {
            var members = households.memberIdsForChange(spaceId, userId);
            var entry = find(spaceId, id);
            change(entry, details, category(spaceId, details.categoryId()), members);
            return entry;
        });
    }

    public void delete(UUID spaceId, UUID userId, UUID id) {
        transactions.execute(() -> {
            var members = households.memberIdsForChange(spaceId, userId);
            var entry = find(spaceId, id);
            entry.requireUnlocked(members);
            if (entry.isPaidFromSharedAccount()) sharedAccounts.use(spaceId);
            entries.delete(entry);
            return entry;
        });
    }

    private void change(Entry entry, EntryDetails details, Category category, List<UUID> members) {
        entry.requireUnlocked(members);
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
        return entries.findByIdAndSpaceId(id, spaceId).orElseThrow(EntryService::entryNotFound);
    }

    private static NotFoundException entryNotFound() {
        return new NotFoundException("finance.entry.not_found");
    }

    private Category category(UUID spaceId, UUID categoryId) {
        return categories
                .findByIdAndSpaceId(categoryId, spaceId)
                .orElseThrow(() -> new NotFoundException("finance.category.not_found"));
    }
}
