package io.github.tiagomcsousa.purseloop.identity.internal.application;

import io.github.tiagomcsousa.purseloop.identity.UserNotProvisionedException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SignInIdentity;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Space;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceRepository;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.User;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.UserRepository;
import io.github.tiagomcsousa.purseloop.shared.RetryingTransactions;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserAccountService {

    private final UserRepository users;
    private final SpaceRepository spaces;
    private final RetryingTransactions transactions;

    UserAccountService(UserRepository users, SpaceRepository spaces, RetryingTransactions transactions) {
        this.users = users;
        this.spaces = spaces;
        this.transactions = transactions;
    }

    public UserProfile signIn(SignInIdentity identity) {
        return transactions.executeFindOrCreate(() -> {
            // Two aggregates in one transaction: a user without a personal space is never valid (ADR-0012).
            var userId = users.findIdBySignInIdentity(identity).orElseGet(() -> create(identity));
            return new UserProfile(userId, spaces.findAccessibleBy(userId));
        });
    }

    @Transactional(readOnly = true)
    public UserProfile find(SignInIdentity identity) {
        var userId = users.findIdBySignInIdentity(identity).orElseThrow(UserNotProvisionedException::new);
        return new UserProfile(userId, spaces.findAccessibleBy(userId));
    }

    private UUID create(SignInIdentity identity) {
        var user = users.save(new User(identity));
        spaces.save(Space.personalFor(user.id()));
        return user.id();
    }
}
