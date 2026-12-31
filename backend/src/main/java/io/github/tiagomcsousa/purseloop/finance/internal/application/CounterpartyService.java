package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.KnownCounterparty;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;

@Service
public class CounterpartyService {

    private static final Limit LIMIT_PER_KIND = Limit.of(500);

    private final EntryRepository entries;

    CounterpartyService(EntryRepository entries) {
        this.entries = entries;
    }

    public List<KnownCounterparty> known(UUID spaceId) {
        return Stream.of(EntryKind.values())
                .flatMap(kind -> entries.findCounterparties(spaceId, kind, LIMIT_PER_KIND).stream())
                .toList();
    }
}
