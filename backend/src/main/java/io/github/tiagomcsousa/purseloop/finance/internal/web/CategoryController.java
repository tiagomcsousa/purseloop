package io.github.tiagomcsousa.purseloop.finance.internal.web;

import io.github.tiagomcsousa.purseloop.finance.internal.application.CategoryService;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.EntryKind;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.SaveId;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryColour;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.CategoryIcon;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.StarterCategory;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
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

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    CategoryResponse create(@PathVariable UUID spaceId, @RequestBody NewCategoryRequest request) {
        return CategoryResponse.from(categoryService.create(
                spaceId,
                SaveId.parse(request.saveId()),
                request.kind(),
                request.name(),
                request.icon(),
                request.colour()));
    }

    @PutMapping("/{id}")
    CategoryResponse change(@PathVariable UUID spaceId, @PathVariable UUID id, @RequestBody CategoryRequest request) {
        return CategoryResponse.from(
                categoryService.change(spaceId, id, request.name(), request.icon(), request.colour()));
    }

    /** Archives the category, because existing entries keep it. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void archive(@PathVariable UUID spaceId, @PathVariable UUID id) {
        categoryService.archive(spaceId, id);
    }

    record NewCategoryRequest(String saveId, EntryKind kind, String name, CategoryIcon icon, CategoryColour colour) {}

    record CategoryRequest(String name, CategoryIcon icon, CategoryColour colour) {}

    record CategoryResponse(
            UUID id,
            EntryKind kind,
            StarterCategory starterKey,
            String name,
            CategoryIcon icon,
            CategoryColour colour,
            boolean archived) {

        static CategoryResponse from(Category category) {
            return new CategoryResponse(
                    category.id(),
                    category.kind(),
                    category.starterKey(),
                    category.name(),
                    category.icon(),
                    category.colour(),
                    category.isArchived());
        }
    }
}
