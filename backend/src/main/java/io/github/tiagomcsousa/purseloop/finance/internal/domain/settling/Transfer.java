package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import io.github.tiagomcsousa.purseloop.shared.Money;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
public class Transfer extends SpaceOwned {

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    // On either side, null is the shared account.
    @Column(name = "from_user_id")
    private UUID fromId;

    @Column(name = "to_user_id")
    private UUID toId;

    @Embedded
    private Money money;

    @Column(name = "transfer_date")
    private LocalDate date;

    @Column(updatable = false)
    private UUID addedBy;

    @Column(updatable = false)
    private UUID saveId;

    private Instant changedAt;

    protected Transfer() {}

    public Transfer(UUID spaceId, SaveId saveId, UUID addedBy, TransferDetails details, List<UUID> members) {
        super(spaceId);
        this.saveId = saveId.value();
        this.addedBy = addedBy;
        change(details, members);
    }

    public void change(TransferDetails details, List<UUID> members) {
        require(
                (details.fromSharedAccount() || members.contains(details.fromId()))
                        && (details.toSharedAccount() || members.contains(details.toId())),
                "finance.transfer.not_member");
        this.fromId = details.fromId();
        this.toId = details.toId();
        this.money = details.money();
        this.date = details.date();
        this.changedAt = Instant.now();
    }

    /** Someone on either side has left the household. The members are the current ones. */
    public boolean isLocked(Collection<UUID> members) {
        return (fromId != null && !members.contains(fromId)) || (toId != null && !members.contains(toId));
    }

    /** Otherwise the position of whoever left would no longer be zero. */
    public void requireUnlocked(Collection<UUID> members) {
        require(!isLocked(members), "finance.transfer.locked");
    }

    public UUID id() {
        return id;
    }

    public UUID fromId() {
        return fromId;
    }

    public UUID toId() {
        return toId;
    }

    public boolean usesSharedAccount() {
        return fromId == null || toId == null;
    }

    public Money money() {
        return money;
    }

    public LocalDate date() {
        return date;
    }

    public UUID addedBy() {
        return addedBy;
    }
}
