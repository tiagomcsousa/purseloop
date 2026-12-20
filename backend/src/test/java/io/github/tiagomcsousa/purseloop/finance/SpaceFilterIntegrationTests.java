package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.Category;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@IntegrationTest
@Import(SpaceFilterIntegrationTests.UnscopedController.class)
class SpaceFilterIntegrationTests {

    @Autowired
    TestApi api;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private List<String> anaCategories;
    private List<String> brunoCategories;

    @BeforeEach
    void createCategories() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        anaCategories = ids(json(ana.get(ana.space("/categories"))));
        brunoCategories = ids(json(bruno.get(bruno.space("/categories"))));
    }

    @Test
    void aQueryWithoutASpaceConditionFindsOnlyTheUsersOwnData() {
        assertThat(anaCategories).isNotEmpty();
        assertThat(strings(json(ana.get("/test/categories")))).containsExactlyInAnyOrderElementsOf(anaCategories);
        assertThat(strings(json(bruno.get("/test/categories")))).containsExactlyInAnyOrderElementsOf(brunoCategories);
    }

    @Test
    void loadingByIdFindsOnlyTheUsersOwnData() {
        var brunoCategory = "/test/categories/" + brunoCategories.getFirst();

        assertThat(bruno.get(brunoCategory)).hasStatusOk();
        assertThat(ana.get(brunoCategory)).hasStatus(404);
    }

    private static List<String> ids(JsonNode categories) {
        return categories
                .valueStream()
                .map(category -> category.get("id").asString())
                .toList();
    }

    private static List<String> strings(JsonNode array) {
        return array.valueStream().map(JsonNode::asString).toList();
    }

    @RestController
    static class UnscopedController {

        private final EntityManager entityManager;

        UnscopedController(EntityManager entityManager) {
            this.entityManager = entityManager;
        }

        @GetMapping("/test/categories")
        List<UUID> all() {
            return entityManager.createQuery("select c from Category c", Category.class).getResultList().stream()
                    .map(Category::id)
                    .toList();
        }

        @GetMapping("/test/categories/{id}")
        ResponseEntity<UUID> one(@PathVariable UUID id) {
            var category = entityManager.find(Category.class, id);
            return category == null ? ResponseEntity.notFound().build() : ResponseEntity.ok(category.id());
        }
    }
}
