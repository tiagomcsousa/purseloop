package io.github.tiagomcsousa.purseloop.identity.internal.domain;

import jakarta.persistence.Embeddable;
import java.util.Objects;

@Embeddable
public record SignInIdentity(String issuer, String subject) {

    public SignInIdentity {
        Objects.requireNonNull(issuer, "issuer");
        Objects.requireNonNull(subject, "subject");
    }
}
