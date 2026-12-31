package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryColour;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryIcon;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.HouseholdCategory;

/** How to show a category that the household created, because it is not in the user's own list. */
record HouseholdCategoryResponse(String name, CategoryIcon icon, CategoryColour colour) {

    static HouseholdCategoryResponse from(HouseholdCategory category) {
        return category == null
                ? null
                : new HouseholdCategoryResponse(category.name(), category.icon(), category.colour());
    }
}
