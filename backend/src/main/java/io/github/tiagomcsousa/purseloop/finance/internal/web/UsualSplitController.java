package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.CurrentUsualSplit;
import io.github.tiagomcsousa.purseloop.finance.internal.application.UsualSplitService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.split.SplitMethod;
import io.github.tiagomcsousa.purseloop.identity.CurrentUser;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/spaces/{spaceId}/usual-split")
class UsualSplitController {

    private final UsualSplitService usualSplitService;
    private final CurrentUser currentUser;

    UsualSplitController(UsualSplitService usualSplitService, CurrentUser currentUser) {
        this.usualSplitService = usualSplitService;
        this.currentUser = currentUser;
    }

    @GetMapping
    UsualSplitResponse get(@PathVariable UUID spaceId) {
        return UsualSplitResponse.from(usualSplitService.get(spaceId));
    }

    @PutMapping
    UsualSplitResponse set(@PathVariable UUID spaceId, @RequestBody UsualSplitRequest request) {
        return UsualSplitResponse.from(usualSplitService.set(
                spaceId,
                currentUser.id(),
                new SplitRequest(request.method(), request.memberIds(), request.shares()).toSplit(),
                request.householdMemberIds() == null ? Set.of() : request.householdMemberIds()));
    }

    /** The household members are those the user saw, also the ones left out. */
    record UsualSplitRequest(
            SplitMethod method,
            Set<UUID> memberIds,
            List<SplitRequest.ShareRequest> shares,
            Set<UUID> householdMemberIds) {}

    record UsualSplitResponse(SplitMethod method, List<UsualShareResponse> shares, boolean wasReset) {

        static UsualSplitResponse from(CurrentUsualSplit usual) {
            var split = usual.split();
            return new UsualSplitResponse(
                    split.method(),
                    split.memberIds().stream()
                            .sorted()
                            .map(member -> new UsualShareResponse(
                                    member, Percentages.text(split.percentages().get(member))))
                            .toList(),
                    usual.wasReset());
        }
    }

    record UsualShareResponse(UUID memberId, String percentage) {}
}
