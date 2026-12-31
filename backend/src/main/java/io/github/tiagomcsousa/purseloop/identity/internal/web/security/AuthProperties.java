package io.github.tiagomcsousa.purseloop.identity.internal.web.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("purseloop.auth")
record AuthProperties(String clientClaim, String clientId) {

    AuthProperties {
        if (clientClaim == null || clientClaim.isBlank() || clientId == null || clientId.isBlank()) {
            throw new IllegalArgumentException("purseloop.auth.client-claim and client-id are required");
        }
    }
}
