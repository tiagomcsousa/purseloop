package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.CategoryTotal;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.JoinedCategories;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.OwnShareRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.ShareTotal;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.Summary;
import io.github.tiagomcsousa.purseloop.identity.Households;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

@Service
public class SummaryService {

    private final EntryRepository entries;
    private final OwnShareRepository shares;
    private final CategoryService categoryService;
    private final Households households;

    SummaryService(
            EntryRepository entries,
            OwnShareRepository shares,
            CategoryService categoryService,
            Households households) {
        this.entries = entries;
        this.shares = shares;
        this.categoryService = categoryService;
        this.households = households;
    }

    public Summary summarise(UUID spaceId, Period period) {
        var ofEntries = entries.totalsByCategory(spaceId, period.firstDay(), period.lastDay());
        return Summary.of(Stream.concat(ofEntries.stream(), totalsOfShares(spaceId, period).stream())
                .toList());
    }

    /** In a personal space, a share counts as spent (ADR-0018). */
    private List<CategoryTotal> totalsOfShares(UUID spaceId, Period period) {
        var totals = households.isHousehold(spaceId)
                ? List.<ShareTotal>of()
                : shares.totalsByCategory(period.firstDay(), period.lastDay());
        if (totals.isEmpty()) {
            return List.of();
        }
        var joined = JoinedCategories.with(categoryService.list(spaceId));
        return totals.stream().map(joined::join).toList();
    }
}
