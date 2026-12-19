package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "app_user")
public class User {

    @Id
    @GeneratedValue
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private Instant createdAt;

    @ElementCollection
    @CollectionTable(name = "sign_in_identity", joinColumns = @JoinColumn(name = "user_id"))
    private Set<SignInIdentity> signInIdentities = new HashSet<>();

    protected User() {}

    public User(SignInIdentity firstIdentity) {
        this.createdAt = Instant.now();
        this.signInIdentities.add(firstIdentity);
    }

    public UUID id() {
        return id;
    }
}
