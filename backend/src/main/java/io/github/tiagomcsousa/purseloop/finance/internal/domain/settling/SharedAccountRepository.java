package io.github.tiagomcsousa.purseloop.finance.internal.domain.settling;

import static io.github.tiagomcsousa.purseloop.shared.BrokenRuleException.require;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.Repository;

public interface SharedAccountRepository extends Repository<SharedAccount, UUID> {

    Optional<SharedAccount> findBySpaceId(UUID spaceId);

    SharedAccount save(SharedAccount sharedAccount);

    /** Every write that involves the account needs this, whether it did before the change or does after it. */
    default void use(UUID spaceId) {
        var account = findBySpaceId(spaceId);
        require(account.isPresent(), "finance.shared_account.off");
        account.get().use();
    }
}
