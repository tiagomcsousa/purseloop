package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.CounterpartyService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.KnownCounterparty;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CounterpartyController {

    private final CounterpartyService counterpartyService;

    CounterpartyController(CounterpartyService counterpartyService) {
        this.counterpartyService = counterpartyService;
    }

    @GetMapping("/api/spaces/{spaceId}/counterparties")
    List<CounterpartyResponse> known(@PathVariable UUID spaceId) {
        return counterpartyService.known(spaceId).stream()
                .map(CounterpartyResponse::from)
                .toList();
    }

    record CounterpartyResponse(EntryKind kind, String name, UUID categoryId) {

        static CounterpartyResponse from(KnownCounterparty known) {
            return new CounterpartyResponse(known.kind(), known.name(), known.categoryId());
        }
    }
}
