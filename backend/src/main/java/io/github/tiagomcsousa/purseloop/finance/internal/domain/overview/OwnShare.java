package io.github.tiagomcsousa.purseloop.finance.internal.domain.overview;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.HouseholdCategory;
import io.github.tiagomcsousa.purseloop.identity.UserOwned;
import io.github.tiagomcsousa.purseloop.shared.Money;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

/**
 * The current user's share of a household expense, also after they left (ADR-0018). It selects only what they may always
 * know: not the full amount, the payer, who added it or the other shares. A share rounded down to zero is none.
 */
@Entity
@Immutable
@Subselect("""
        select s.entry_id, s.user_id, s.space_id, s.amount, e.currency, e.entry_date, e.counterparty, e.description,
               e.category_id, c.starter_key, c.name as category_name, c.icon, c.colour
        from entry_share s
        join entry e on e.id = s.entry_id
        join category c on c.id = e.category_id
        where s.amount > 0
        """)
@Synchronize({"entry_share", "entry", "category"})
public class OwnShare extends UserOwned {

    /** Unique for one user, and nobody can read the shares of another one. */
    @Id
    private UUID entryId;

    private UUID spaceId;

    @Embedded
    private Money money;

    @Column(name = "entry_date")
    private LocalDate date;

    private String counterparty;

    private String description;

    @Embedded
    private HouseholdCategory category;

    protected OwnShare() {}

    public UUID entryId() {
        return entryId;
    }

    public UUID spaceId() {
        return spaceId;
    }

    public Money money() {
        return money;
    }

    public LocalDate date() {
        return date;
    }

    public String counterparty() {
        return counterparty;
    }

    public String description() {
        return description;
    }

    public HouseholdCategory category() {
        return category;
    }
}
