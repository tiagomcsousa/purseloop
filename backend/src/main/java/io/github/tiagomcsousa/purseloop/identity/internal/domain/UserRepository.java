package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface UserRepository extends Repository<User, UUID> {

    User save(User user);

    @Query("""
            select u.id from User u join u.signInIdentities i
            where i.issuer = :#{#identity.issuer()} and i.subject = :#{#identity.subject()}
            """)
    Optional<UUID> findIdBySignInIdentity(SignInIdentity identity);
}
