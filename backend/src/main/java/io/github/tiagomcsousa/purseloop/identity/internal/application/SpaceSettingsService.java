package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceRepository;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.Currency;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SpaceSettingsService {

    private final SpaceRepository spaces;
    private final RetryingTransactions transactions;

    SpaceSettingsService(SpaceRepository spaces, RetryingTransactions transactions) {
        this.spaces = spaces;
        this.transactions = transactions;
    }

    public void changeDefaultCurrency(UUID spaceId, UUID userId, Currency currency) {
        transactions.execute(() -> {
            var space = spaces.findById(spaceId).orElseThrow();
            space.changeDefaultCurrency(userId, currency);
            return space;
        });
    }
}
