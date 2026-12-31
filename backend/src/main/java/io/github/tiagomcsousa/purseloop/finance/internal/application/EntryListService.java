package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.EntryCursor;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.EntryPage;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.JoinedCategories;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.OwnShareRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.PersonalShare;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.Transfer;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.TransferRepository;
import io.github.tiagomcsousa.purseloop.identity.Households;
import io.github.tiagomcsousa.purseloop.shared.BrokenRuleException;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;

@Service
public class EntryListService {

    private static final int LARGEST_PAGE = 500;

    private final EntryRepository entries;
    private final TransferRepository transfers;
    private final OwnShareRepository shares;
    private final CategoryRepository categories;
    private final CategoryService categoryService;
    private final Households households;

    EntryListService(
            EntryRepository entries,
            TransferRepository transfers,
            OwnShareRepository shares,
            CategoryRepository categories,
            CategoryService categoryService,
            Households households) {
        this.entries = entries;
        this.transfers = transfers;
        this.shares = shares;
        this.categories = categories;
        this.categoryService = categoryService;
        this.households = households;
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
}
