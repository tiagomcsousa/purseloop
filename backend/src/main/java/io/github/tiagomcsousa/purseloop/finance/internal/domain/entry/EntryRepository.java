package io.github.tiagomcsousa.purseloop.finance.internal.domain.entry;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.MemberTotal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface EntryRepository extends Repository<Entry, UUID> {

    Entry save(Entry entry);

    void delete(Entry entry);

    /** In any space of the current user. Prefer the next one when the space is known. */
    Optional<Entry> findById(UUID id);

    Optional<Entry> findByIdAndSpaceId(UUID id, UUID spaceId);

    Optional<Entry> findBySaveIdAndSpaceId(UUID saveId, UUID spaceId);

    /** Newest first. IDs are UUIDv7, so they follow the order of creation. */
    @Query("""
            select e from Entry e
            where e.spaceId = :spaceId and e.date between :firstDay and :lastDay
              and (:categoryId is null or e.categoryId = :categoryId)
              and (e.date < :afterDate or (e.date = :afterDate and e.id < :afterId))
            order by e.date desc, e.id desc
            """)
    List<Entry> findAfter(
            UUID spaceId,
            LocalDate firstDay,
            LocalDate lastDay,
            UUID categoryId,
            LocalDate afterDate,
            UUID afterId,
            Limit limit);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.CategoryTotal(
                e.kind, e.categoryId, e.money.currency, sum(e.money.amount))
            from Entry e
            where e.spaceId = :spaceId and e.date between :firstDay and :lastDay
            group by e.kind, e.categoryId, e.money.currency
            """)
    List<CategoryTotal> totalsByCategory(UUID spaceId, LocalDate firstDay, LocalDate lastDay);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.MemberTotal(
                e.payerId, e.money.currency, sum(e.money.amount))
            from Entry e
            where e.spaceId = :spaceId and e.payerId is not null
            group by e.payerId, e.money.currency
            """)
    List<MemberTotal> totalsPaid(UUID spaceId);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.MemberTotal(
                key(s), e.money.currency, sum(s.amount))
            from Entry e join e.shares s
            where e.spaceId = :spaceId
            group by key(s), e.money.currency
            """)
    List<MemberTotal> totalsOfShares(UUID spaceId);

    /** The latest entry of each counterparty, most recently added first. */
    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.KnownCounterparty(
                e.kind, e.counterparty, e.categoryId)
            from Entry e
            where e.spaceId = :spaceId and e.kind = :kind and e.counterparty is not null
              and not exists (
                select 1 from Entry later
                where later.spaceId = e.spaceId and later.kind = e.kind
                  and later.counterparty = e.counterparty and later.id > e.id)
            order by e.id desc
            """)
    List<KnownCounterparty> findCounterparties(UUID spaceId, EntryKind kind, Limit limit);
}
