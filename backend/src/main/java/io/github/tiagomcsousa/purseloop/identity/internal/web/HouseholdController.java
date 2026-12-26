package io.github.tiagomcsousa.purseloop.identity.internal.web;

import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import io.github.tiagomcsousa.purseloop.identity.internal.application.HouseholdService;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.DisplayName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.HouseholdName;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.Role;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HouseholdController {

    private final HouseholdService householdService;
    private final CurrentUser currentUser;

    HouseholdController(HouseholdService householdService, CurrentUser currentUser) {
        this.householdService = householdService;
        this.currentUser = currentUser;
    }

    @PostMapping("/api/households")
    SpaceResponse create(@RequestBody HouseholdRequest request) {
        return SpaceResponse.from(householdService.create(
                currentUser.id(), new HouseholdName(request.name()), new DisplayName(request.displayName())));
    }

    @GetMapping("/api/spaces/{spaceId}/members")
    List<MemberResponse> members(@PathVariable UUID spaceId) {
        return householdService.members(spaceId).stream()
                .map(member -> new MemberResponse(member.userId(), member.displayName(), member.role()))
                .toList();
    }

    @PutMapping("/api/spaces/{spaceId}/name")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void rename(@PathVariable UUID spaceId, @RequestBody NameRequest request) {
        householdService.rename(spaceId, currentUser.id(), new HouseholdName(request.name()));
    }

    @PutMapping("/api/spaces/{spaceId}/display-name")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeDisplayName(@PathVariable UUID spaceId, @RequestBody DisplayNameRequest request) {
        householdService.changeDisplayName(spaceId, currentUser.id(), new DisplayName(request.displayName()));
    }

    record HouseholdRequest(String name, String displayName) {}

    record MemberResponse(UUID userId, String displayName, Role role) {}

    record NameRequest(String name) {}

    record DisplayNameRequest(String displayName) {}
}
