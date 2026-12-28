package io.github.tiagomcsousa.purseloop.finance.internal.application;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryCursor;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryDetails;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryPage;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.JoinedCategories;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.OwnShareRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.PersonalShare;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SharedAccountRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Transfer;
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
    private final OwnShareRepository shares;
    private final CategoryRepository categories;
    private final SharedAccountRepository sharedAccounts;
    private final CategoryService categoryService;
    private final Households households;
    private final RetryingTransactions transactions;

    EntryService(
            EntryRepository entries,
            TransferRepository transfers,
            OwnShareRepository shares,
            CategoryRepository categories,
            SharedAccountRepository sharedAccounts,
            CategoryService categoryService,
            Households households,
            RetryingTransactions transactions) {
        this.entries = entries;
        this.transfers = transfers;
        this.shares = shares;
        this.categories = categories;
        this.sharedAccounts = sharedAccounts;
        this.categoryService = categoryService;
        this.households = households;
        this.transactions = transactions;
    }

    /** In a personal space, also the user's shares of household expenses and the transfers they are part of. */
    public EntryPage list(UUID spaceId, UUID userId, Period period, UUID categoryId, EntryCursor cursor, int size) {
        if (size < 1 || size > LARGEST_PAGE) {
            throw new BrokenRuleException("finance.entry.page_size_invalid");
        }
        var after = cursor == null ? EntryCursor.startOf(period) : cursor;
        var limit = Limit.of(size + 1);
        var members = households.memberIds(spaceId);
        var isHousehold = !members.isEmpty();
        // A transfer has no category.
        var foundTransfers = categoryId != null
                ? List.<Transfer>of()
                : transfersAfter(spaceId, userId, isHousehold, period, after, limit);
        return EntryPage.firstOf(
                entries.findAfter(
                        spaceId, period.firstDay(), period.lastDay(), categoryId, after.date(), after.id(), limit),
                foundTransfers,
                isHousehold ? List.of() : sharesAfter(spaceId, period, categoryId, after, limit),
                // A user is in one household at most, so all their transfers are from the same one.
                isHousehold || foundTransfers.isEmpty()
                        ? members
                        : households.memberIds(foundTransfers.getFirst().spaceId()),
                size);
    }

    private List<Transfer> transfersAfter(
            UUID spaceId, UUID userId, boolean isHousehold, Period period, EntryCursor after, Limit limit) {
        return isHousehold
                ? transfers.findAfter(spaceId, period.firstDay(), period.lastDay(), after.date(), after.id(), limit)
                : transfers.findOwnAfter(userId, period.firstDay(), period.lastDay(), after.date(), after.id(), limit);
    }

    private List<PersonalShare> sharesAfter(
            UUID spaceId, Period period, UUID categoryId, EntryCursor after, Limit limit) {
        var starterKey = categoryId == null
                ? null
                : categories
                        .findByIdAndSpaceId(categoryId, spaceId)
                        .filter(category -> category.kind() == EntryKind.EXPENSE)
                        .map(Category::starterKey)
                        .orElse(null);
        var found = shares.findAfter(
                period.firstDay(),
                period.lastDay(),
                starterKey,
                starterKey == null ? categoryId : null,
                after.date(),
                after.id(),
                limit);
        if (found.isEmpty()) {
            return List.of();
        }
        var joined = JoinedCategories.with(categoryService.list(spaceId));
        return found.stream().map(joined::join).toList();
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
