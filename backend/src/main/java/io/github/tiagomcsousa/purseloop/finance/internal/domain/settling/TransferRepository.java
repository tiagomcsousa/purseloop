package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface TransferRepository extends Repository<Transfer, UUID> {

    Transfer save(Transfer transfer);

    void delete(Transfer transfer);

    Optional<Transfer> findByIdAndSpaceId(UUID id, UUID spaceId);

    Optional<Transfer> findBySaveIdAndSpaceId(UUID saveId, UUID spaceId);

    List<Transfer> findBySpaceId(UUID spaceId, Limit limit);

    /** In the same order as entries. */
    @Query("""
            select t from Transfer t
            where t.spaceId = :spaceId and t.date between :firstDay and :lastDay
              and (t.date < :afterDate or (t.date = :afterDate and t.id < :afterId))
            order by t.date desc, t.id desc
            """)
    List<Transfer> findAfter(
            UUID spaceId, LocalDate firstDay, LocalDate lastDay, LocalDate afterDate, UUID afterId, Limit limit);

    /** Those that a user made or received in their household. The space filter hides them once they have left. */
    @Query("""
            select t from Transfer t
            where (t.fromId = :userId or t.toId = :userId) and t.date between :firstDay and :lastDay
              and (t.date < :afterDate or (t.date = :afterDate and t.id < :afterId))
            order by t.date desc, t.id desc
            """)
    List<Transfer> findOwnAfter(
            UUID userId, LocalDate firstDay, LocalDate lastDay, LocalDate afterDate, UUID afterId, Limit limit);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.MemberTotal(
                t.fromId, t.money.currency, sum(t.money.amount))
            from Transfer t
            where t.spaceId = :spaceId
            group by t.fromId, t.money.currency
            """)
    List<MemberTotal> totalsMade(UUID spaceId);

    @Query("""
            select new io.github.tiagomcsousa.purseloop.finance.internal.domain.settling.MemberTotal(
                t.toId, t.money.currency, sum(t.money.amount))
            from Transfer t
            where t.spaceId = :spaceId
            group by t.toId, t.money.currency
            """)
    List<MemberTotal> totalsReceived(UUID spaceId);
}
