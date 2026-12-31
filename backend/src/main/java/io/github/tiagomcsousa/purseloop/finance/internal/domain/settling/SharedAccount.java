package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

/** Whether a household uses one. What was added, taken out and paid is in its transfers and expenses (ADR-0017). */
@Entity
public class SharedAccount extends SpaceOwned {

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private boolean enabled;

    // Written with every use, so that recording something with the account conflicts with turning it off.
    private Instant changedAt = Instant.now();

    protected SharedAccount() {}

    public SharedAccount(UUID spaceId) {
        super(spaceId);
    }

    public void turnOn() {
        if (enabled) return;
        this.enabled = true;
        this.changedAt = Instant.now();
    }

    public void turnOff(List<Positions> unsettled) {
        if (!enabled) return;
        require(unsettled.isEmpty(), "finance.shared_account.not_settled");
        this.enabled = false;
        this.changedAt = Instant.now();
    }

    public void use() {
        require(enabled, "finance.shared_account.off");
        this.changedAt = Instant.now();
    }

    public boolean isEnabled() {
        return enabled;
    }
}
