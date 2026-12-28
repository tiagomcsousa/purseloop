package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.EntryService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryCursor;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryDetails;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryPage;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.PersonalShare;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SplitMethod;
import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/spaces/{spaceId}/entries")
class EntryController {

    private final EntryService entryService;
    private final CurrentUser currentUser;

    EntryController(EntryService entryService, CurrentUser currentUser) {
        this.entryService = entryService;
        this.currentUser = currentUser;
    }

    @GetMapping
    EntryPageResponse list(
            @PathVariable UUID spaceId,
            @RequestParam(required = false) String period,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "50") int size) {
        return EntryPageResponse.from(entryService.list(
                spaceId,
                currentUser.id(),
                period == null ? Period.EVERYTHING : Period.parse(period),
                categoryId,
                cursor == null ? null : EntryCursor.parse(cursor),
                size));
    }

    @GetMapping("/{id}")
    EntryResponse get(@PathVariable UUID spaceId, @PathVariable UUID id) {
        var entry = entryService.get(spaceId, id);
        return EntryResponse.from(entry, entryService.isLocked(entry));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    EntryResponse add(@PathVariable UUID spaceId, @RequestBody EntryRequest request) {
        var userId = currentUser.id();
        var saveId = SaveId.parse(request.saveId());
        var details = request.toDetails();
        return EntryResponse.unlocked(
                request.personalEntryId() == null
                        ? entryService.add(spaceId, userId, saveId, details)
                        : entryService.moveToHousehold(spaceId, userId, request.personalEntryId(), saveId, details));
    }

    @PutMapping("/{id}")
    EntryResponse change(@PathVariable UUID spaceId, @PathVariable UUID id, @RequestBody EntryRequest request) {
        return EntryResponse.unlocked(entryService.change(spaceId, currentUser.id(), id, request.toDetails()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID spaceId, @PathVariable UUID id) {
        entryService.delete(spaceId, currentUser.id(), id);
    }

    /** The save ID and the personal entry to move are only for a new entry. A change already names its entry. */
    record EntryRequest(
            String saveId,
            UUID personalEntryId,
            EntryKind kind,
            BigDecimal amount,
            String currency,
            LocalDate date,
            UUID categoryId,
            String counterparty,
            String description,
            UUID payerId,
            Boolean paidFromSharedAccount,
            SplitRequest split) {

        EntryDetails toDetails() {
            return new EntryDetails(
                    kind,
                    Money.of(amount, currency),
                    date,
                    categoryId,
                    counterparty,
                    description,
                    payerId,
                    Boolean.TRUE.equals(paidFromSharedAccount),
                    split == null ? null : split.toSplit());
        }
    }

    record SplitResponse(SplitMethod method, List<ShareResponse> shares) {

        static SplitResponse from(Entry entry) {
            return new SplitResponse(
                    entry.splitMethod(),
                    entry.shares().entrySet().stream()
                            .sorted(Map.Entry.comparingByKey())
                            .map(share -> new ShareResponse(
                                    share.getKey(),
                                    share.getValue().amount().toPlainString(),
                                    Percentages.text(entry.percentages().get(share.getKey()))))
                            .toList());
        }
    }

    record ShareResponse(UUID memberId, String amount, String percentage) {}

    record EntryResponse(
            UUID id,
            EntryKind kind,
            String amount,
            String currency,
            LocalDate date,
            UUID categoryId,
            String counterparty,
            String description,
            UUID payerId,
            boolean paidFromSharedAccount,
            UUID addedBy,
            SplitResponse split,
            boolean locked) {

        /** One that was just saved, which nobody can do with a locked one. */
        static EntryResponse unlocked(Entry entry) {
            return from(entry, false);
        }

        static EntryResponse from(Entry entry, boolean locked) {
            return new EntryResponse(
                    entry.id(),
                    entry.kind(),
                    entry.money().amount().toPlainString(),
                    entry.money().currency().getCurrencyCode(),
                    entry.date(),
                    entry.categoryId(),
                    entry.counterparty(),
                    entry.description(),
                    entry.payerId(),
                    entry.isPaidFromSharedAccount(),
                    entry.addedBy(),
                    entry.splitMethod() == null ? null : SplitResponse.from(entry),
                    locked);
        }
    }

    /** Has the ID of the expense and its space, so that a member can open it. */
    record OwnShareResponse(
            UUID entryId,
            UUID spaceId,
            String amount,
            String currency,
            LocalDate date,
            UUID categoryId,
            HouseholdCategoryResponse householdCategory,
            String counterparty,
            String description) {

        static OwnShareResponse from(PersonalShare personal) {
            var share = personal.share();
            return new OwnShareResponse(
                    share.entryId(),
                    share.spaceId(),
                    share.money().amount().toPlainString(),
                    share.money().currency().getCurrencyCode(),
                    share.date(),
                    personal.categoryId(),
                    HouseholdCategoryResponse.from(personal.householdCategory()),
                    share.counterparty(),
                    share.description());
        }
    }

    record EntryPageResponse(
            List<EntryResponse> entries,
            List<TransferResponse> transfers,
            List<OwnShareResponse> shares,
            String nextCursor) {

        static EntryPageResponse from(EntryPage page) {
            return new EntryPageResponse(
                    page.entries().stream()
                            .map(entry -> EntryResponse.from(entry, entry.isLocked(page.members())))
                            .toList(),
                    page.transfers().stream()
                            .map(transfer -> TransferResponse.from(transfer, transfer.isLocked(page.members())))
                            .toList(),
                    page.shares().stream().map(OwnShareResponse::from).toList(),
                    page.nextCursor() == null ? null : page.nextCursor().toString());
        }
    }
}
