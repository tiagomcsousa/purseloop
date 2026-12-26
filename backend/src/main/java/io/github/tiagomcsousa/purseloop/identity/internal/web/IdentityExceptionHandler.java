package io.github.tiagomcsousa.purseloop.identity.internal.web;

import io.github.tiagomcsousa.purseloop.identity.UserNotProvisionedException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.AlreadyInHouseholdException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.InvitationClosedException;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.OwnerOnlyException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class IdentityExceptionHandler {

    private final BearerTokenAuthenticationEntryPoint bearerChallenge = new BearerTokenAuthenticationEntryPoint();

    @ExceptionHandler
    ProblemDetail unauthenticated(
            AuthenticationException exception, HttpServletRequest request, HttpServletResponse response) {
        bearerChallenge.commence(request, response, exception);
        return problem(HttpStatus.UNAUTHORIZED, "identity.token.invalid");
    }

    @ExceptionHandler
    ProblemDetail notProvisioned(UserNotProvisionedException exception) {
        return problem(HttpStatus.FORBIDDEN, "identity.user.not_provisioned");
    }

    @ExceptionHandler
    ProblemDetail spaceNotFound(SpaceNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, "identity.space.not_found");
    }

    @ExceptionHandler
    ProblemDetail ownerOnly(OwnerOnlyException exception) {
        return problem(HttpStatus.FORBIDDEN, "identity.space.owner_only");
    }

    @ExceptionHandler
    ProblemDetail invitationClosed(InvitationClosedException exception) {
        return problem(HttpStatus.GONE, exception.code());
    }

    @ExceptionHandler
    ProblemDetail alreadyInHousehold(AlreadyInHouseholdException exception) {
        return problem(HttpStatus.CONFLICT, exception.code());
    }

    private static ProblemDetail problem(HttpStatus status, String code) {
        var problem = ProblemDetail.forStatus(status);
        problem.setProperty("code", code);
        return problem;
    }
}
