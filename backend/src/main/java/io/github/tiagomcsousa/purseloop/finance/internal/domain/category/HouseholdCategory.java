package io.github.tiagomcsousa.purseloop.finance.internal.domain.category;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.UUID;

/** The category of a household expense, as someone with a share in it sees it. */
@Embeddable
public record HouseholdCategory(
        @Column(name = "category_id") UUID id,
        @Enumerated(EnumType.STRING) StarterCategory starterKey,
        @Column(name = "category_name") String name,
        @Enumerated(EnumType.STRING) CategoryIcon icon,
        @Enumerated(EnumType.STRING) CategoryColour colour) {

    /** The household created it, so the user has no category of their own to join it with. */
    public boolean isSeparate() {
        return starterKey == null;
    }
}
