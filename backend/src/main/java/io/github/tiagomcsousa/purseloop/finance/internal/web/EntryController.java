package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.EntryListService;
import io.github.tiagomcsousa.purseloop.finance.internal.application.EntryService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.EntryCursor;
import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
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
    private final EntryListService entryListService;
    private final CurrentUser currentUser;

    EntryController(EntryService entryService, EntryListService entryListService, CurrentUser currentUser) {
        this.entryService = entryService;
        this.entryListService = entryListService;
        this.currentUser = currentUser;
    }

    @GetMapping
    EntryPageResponse list(
            @PathVariable UUID spaceId,
            @RequestParam(required = false) String period,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "50") int size) {
        return EntryPageResponse.from(entryListService.list(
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
}
