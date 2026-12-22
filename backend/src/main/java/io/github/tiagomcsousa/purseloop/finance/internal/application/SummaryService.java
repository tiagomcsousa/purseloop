package io.github.tiagomcsousa.purseloop.finance.internal.application;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryRepository;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Period;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Summary;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SummaryService {

    private final EntryRepository entries;

    SummaryService(EntryRepository entries) {
        this.entries = entries;
    }

    public Summary summarise(UUID spaceId, Period period) {
        return Summary.of(entries.totalsByCategory(spaceId, period.firstDay(), period.lastDay()));
    }
}
