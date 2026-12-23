package io.github.tiagomcsousa.purseloop.identity.internal.web;

import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.identity.internal.application.SpaceSettingsService;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SpaceSettingsController {

    private final SpaceSettingsService spaceSettingsService;
    private final CurrentUser currentUser;

    SpaceSettingsController(SpaceSettingsService spaceSettingsService, CurrentUser currentUser) {
        this.spaceSettingsService = spaceSettingsService;
        this.currentUser = currentUser;
    }

    @PutMapping("/api/spaces/{spaceId}/default-currency")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeDefaultCurrency(@PathVariable UUID spaceId, @RequestBody DefaultCurrencyRequest request) {
        spaceSettingsService.changeDefaultCurrency(spaceId, currentUser.id(), Money.currencyOf(request.currency()));
    }

    record DefaultCurrencyRequest(String currency) {}
}
