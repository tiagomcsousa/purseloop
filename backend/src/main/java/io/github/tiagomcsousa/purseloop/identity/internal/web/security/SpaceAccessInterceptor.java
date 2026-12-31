package io.github.tiagomcsousa.purseloop.identity.internal.web.security;

import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SpaceNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Component
class SpaceAccessInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    private final CurrentUser currentUser;

    SpaceAccessInterceptor(CurrentUser currentUser) {
        this.currentUser = currentUser;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/spaces/**");
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE) instanceof Map<?, ?> variables
                && variables.get("spaceId") instanceof String spaceId
                && !isAccessible(spaceId)) {
            throw new SpaceNotFoundException();
        }
        return true;
    }

    private boolean isAccessible(String spaceId) {
        return currentUser.spaceIds().stream().map(UUID::toString).anyMatch(spaceId::equalsIgnoreCase);
    }
}
