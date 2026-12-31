package io.github.tiagomcsousa.purseloop.finance.internal.domain.overview;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.StarterCategory;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Only finds the current user's shares, see {@link OwnShare}. */
public interface OwnShareRepository extends Repository<OwnShare, UUID> {

    /** In the same order as entries. */
    @Query("""
            select s from OwnShare s
            where s.date between :firstDay and :lastDay
              and (:starterKey is null or s.category.starterKey = :starterKey)
              and (:separateCategoryId is null
                or (s.category.id = :separateCategoryId and s.category.starterKey is null))
              and (s.date < :afterDate or (s.date = :afterDate and s.entryId < :afterId))
            order by s.date desc, s.entryId desc
            """)
    List<OwnShare> findAfter(
            LocalDate firstDay,
            LocalDate lastDay,
            StarterCategory starterKey,
            UUID separateCategoryId,
            LocalDate afterDate,
            UUID afterId,
            Limit limit);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.ShareTotal(
                s.category, s.money.currency, sum(s.money.amount))
            from OwnShare s
            where s.date between :firstDay and :lastDay
            group by s.category, s.money.currency
            """)
    List<ShareTotal> totalsByCategory(LocalDate firstDay, LocalDate lastDay);
}
