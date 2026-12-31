package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.SummaryService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.Summary;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SummaryController {

    private final SummaryService summaryService;

    SummaryController(SummaryService summaryService) {
        this.summaryService = summaryService;
    }

    @GetMapping("/api/spaces/{spaceId}/summary")
    SummaryResponse summary(@PathVariable UUID spaceId, @RequestParam String period) {
        return SummaryResponse.from(summaryService.summarise(spaceId, Period.parse(period)));
    }

    record SummaryResponse(List<TotalsResponse> totals, List<CategoryResponse> categories) {

        static SummaryResponse from(Summary summary) {
            var totals = summary.totals().stream()
                    .map(total -> new TotalsResponse(
                            total.spent().currency().getCurrencyCode(),
                            total.spent().amount().toPlainString(),
                            total.earned().amount().toPlainString()))
                    .toList();
            var categories = summary.categories().stream()
                    .map(category -> new CategoryResponse(
                            category.kind(),
                            category.categoryId(),
                            category.total().currency().getCurrencyCode(),
                            category.total().amount().toPlainString(),
                            HouseholdCategoryResponse.from(category.householdCategory())))
                    .toList();
            return new SummaryResponse(totals, categories);
        }
    }

    record TotalsResponse(String currency, String spent, String earned) {}

    record CategoryResponse(
            EntryKind kind,
            UUID categoryId,
            String currency,
            String amount,
            HouseholdCategoryResponse householdCategory) {}
}
