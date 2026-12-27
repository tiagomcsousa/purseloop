package io.github.tiagomcsousa.purseloop.finance.internal.web;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.application.SharedAccountService;
import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/spaces/{spaceId}/shared-account")
class SharedAccountController {

    private final SharedAccountService sharedAccountService;
    private final CurrentUser currentUser;

    SharedAccountController(SharedAccountService sharedAccountService, CurrentUser currentUser) {
        this.sharedAccountService = sharedAccountService;
        this.currentUser = currentUser;
    }

    @GetMapping
    SharedAccountResponse get(@PathVariable UUID spaceId) {
        return new SharedAccountResponse(sharedAccountService.isEnabled(spaceId));
    }

    @PutMapping
    SharedAccountResponse set(@PathVariable UUID spaceId, @RequestBody SharedAccountRequest request) {
        require(request.enabled() != null, "finance.shared_account.enabled_missing");
        return new SharedAccountResponse(
                request.enabled()
                        ? sharedAccountService.turnOn(spaceId, currentUser.id())
                        : sharedAccountService.turnOff(spaceId, currentUser.id()));
    }

    record SharedAccountRequest(Boolean enabled) {}

    record SharedAccountResponse(boolean enabled) {}
}
