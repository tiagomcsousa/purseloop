package io.github.tiagomcsousa.purseloop.identity.internal.web;

import io.github.tiagomcsousa.purseloop.identity.internal.application.UserAccountService;
import io.github.tiagomcsousa.purseloop.identity.internal.application.UserProfile;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Role;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceType;
import java.util.Currency;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class MeController {

    private final UserAccountService userAccountService;

    MeController(UserAccountService userAccountService) {
        this.userAccountService = userAccountService;
    }

    @GetMapping("/api/me")
    MeResponse me(@AuthenticationPrincipal Jwt token) {
        return MeResponse.from(userAccountService.signIn(TokenCurrentUser.signInIdentity(token)));
    }

    record MeResponse(UUID id, List<SpaceResponse> spaces) {

        static MeResponse from(UserProfile profile) {
            var spaces = profile.spaces().stream()
                    .map(space ->
                            new SpaceResponse(space.spaceId(), space.type(), space.role(), space.defaultCurrency()))
                    .toList();
            return new MeResponse(profile.userId(), spaces);
        }
    }

    record SpaceResponse(UUID id, SpaceType type, Role role, Currency defaultCurrency) {}
}
