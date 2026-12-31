package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.PersonalShare;
import java.time.LocalDate;
import java.util.UUID;

/** Has the ID of the expense and its space, so that a member can open it. */
record OwnShareResponse(
        UUID entryId,
        UUID spaceId,
        String amount,
        String currency,
        LocalDate date,
        UUID categoryId,
        HouseholdCategoryResponse householdCategory,
        String counterparty,
        String description) {

    static OwnShareResponse from(PersonalShare personal) {
        var share = personal.share();
        return new OwnShareResponse(
                share.entryId(),
                share.spaceId(),
                share.money().amount().toPlainString(),
                share.money().currency().getCurrencyCode(),
                share.date(),
                personal.categoryId(),
                HouseholdCategoryResponse.from(personal.householdCategory()),
                share.counterparty(),
                share.description());
    }
}
