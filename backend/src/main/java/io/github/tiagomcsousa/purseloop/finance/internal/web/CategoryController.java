package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.CategoryService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryColour;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.CategoryIcon;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.StarterCategory;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/spaces/{spaceId}/categories")
class CategoryController {

    private final CategoryService categoryService;

    CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    List<CategoryResponse> list(@PathVariable UUID spaceId) {
        return categoryService.list(spaceId).stream()
                .map(CategoryResponse::from)
                .toList();
    }

    record CategoryResponse(
            UUID id, EntryKind kind, StarterCategory starterKey, CategoryIcon icon, CategoryColour colour) {

        static CategoryResponse from(Category category) {
            return new CategoryResponse(
                    category.id(), category.kind(), category.starterKey(), category.icon(), category.colour());
        }
    }
}
