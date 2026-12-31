package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.SettlingService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.TransferDetails;
import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/spaces/{spaceId}/transfers")
class TransferController {

    private final SettlingService settlingService;
    private final CurrentUser currentUser;

    TransferController(SettlingService settlingService, CurrentUser currentUser) {
        this.settlingService = settlingService;
        this.currentUser = currentUser;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TransferResponse add(@PathVariable UUID spaceId, @RequestBody TransferRequest request) {
        return TransferResponse.unlocked(
                settlingService.add(spaceId, currentUser.id(), SaveId.parse(request.saveId()), request.toDetails()));
    }

    @PutMapping("/{id}")
    TransferResponse change(@PathVariable UUID spaceId, @PathVariable UUID id, @RequestBody TransferRequest request) {
        return TransferResponse.unlocked(settlingService.change(spaceId, currentUser.id(), id, request.toDetails()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID spaceId, @PathVariable UUID id) {
        settlingService.delete(spaceId, currentUser.id(), id);
    }

    /** The save ID is only for a new transfer. */
    record TransferRequest(
            String saveId,
            UUID fromId,
            Boolean fromSharedAccount,
            UUID toId,
            Boolean toSharedAccount,
            BigDecimal amount,
            String currency,
            LocalDate date) {

        TransferDetails toDetails() {
            return new TransferDetails(
                    fromId,
                    Boolean.TRUE.equals(fromSharedAccount),
                    toId,
                    Boolean.TRUE.equals(toSharedAccount),
                    Money.of(amount, currency),
                    date);
        }
    }
}
