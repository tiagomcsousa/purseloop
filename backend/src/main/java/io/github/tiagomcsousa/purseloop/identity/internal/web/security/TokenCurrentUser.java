package io.github.tiagomcsousa.purseloop.identity.internal.web.security;

import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.identity.internal.application.UserAccountService;
import io.github.tiagomcsousa.purseloop.identity.internal.application.UserProfile;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SignInIdentity;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceAccess;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.context.annotation.RequestScope;

@Component
@RequestScope
public class TokenCurrentUser implements CurrentUser {

    private final UserAccountService userAccountService;
    private UserProfile profile;

    TokenCurrentUser(UserAccountService userAccountService) {
        this.userAccountService = userAccountService;
    }

    @Override
    public UUID id() {
        return profile().userId();
    }

    @Override
    public Set<UUID> spaceIds() {
        return profile().spaces().stream().map(SpaceAccess::spaceId).collect(Collectors.toUnmodifiableSet());
    }

    private UserProfile profile() {
        if (profile == null) {
            profile = load();
        }
        return profile;
    }

    private UserProfile load() {
        if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken authentication) {
            return userAccountService.find(signInIdentity(authentication.getToken()));
        }
        throw new IllegalStateException("There is no signed-in user");
    }

    public static SignInIdentity signInIdentity(Jwt token) {
        return new SignInIdentity(token.getClaimAsString("iss"), token.getSubject());
    }
}
