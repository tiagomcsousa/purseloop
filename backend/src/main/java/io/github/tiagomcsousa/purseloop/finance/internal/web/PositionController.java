package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.SettlingService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.Positions;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.SuggestedTransfer;
import io.github.tiagomcsousa.purseloop.shared.Money;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/spaces/{spaceId}/positions")
class PositionController {

    private final SettlingService settlingService;

    PositionController(SettlingService settlingService) {
        this.settlingService = settlingService;
    }

    @GetMapping
    List<PositionsResponse> get(@PathVariable UUID spaceId) {
        return settlingService.positions(spaceId).stream()
                .map(PositionsResponse::from)
                .toList();
    }

    record PositionsResponse(
            String currency, List<PositionResponse> positions, List<SuggestedTransferResponse> suggestedTransfers) {

        static PositionsResponse from(Positions positions) {
            return new PositionsResponse(
                    positions.currency().getCurrencyCode(),
                    positions.amounts().entrySet().stream()
                            .map(each -> new PositionResponse(
                                    each.getKey(),
                                    new Money(each.getValue(), positions.currency())
                                            .amount()
                                            .toPlainString()))
                            .toList(),
                    positions.suggestedTransfers().stream()
                            .map(SuggestedTransferResponse::from)
                            .toList());
        }
    }

    record PositionResponse(UUID memberId, String amount) {}

    record SuggestedTransferResponse(
            UUID fromId, boolean fromSharedAccount, UUID toId, boolean toSharedAccount, String amount) {

        static SuggestedTransferResponse from(SuggestedTransfer suggested) {
            return new SuggestedTransferResponse(
                    suggested.fromId(),
                    suggested.fromId() == null,
                    suggested.toId(),
                    suggested.toId() == null,
                    suggested.money().amount().toPlainString());
        }
    }
}
