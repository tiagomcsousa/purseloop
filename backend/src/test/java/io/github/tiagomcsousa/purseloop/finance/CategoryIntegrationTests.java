package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class CategoryIntegrationTests {

    @Autowired
    TestApi api;

    private TestApi.Person ana;
    private TestApi.Person bruno;

    @BeforeEach
    void signUp() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
    }

    @Test
    void aSpaceStartsWithTheStarterCategories() {
        var categories = categoriesOf(ana);

        assertThat(starterKeys(categories, "EXPENSE"))
                .containsExactly(
                        "HOUSING", "EATING_OUT", "GROCERIES", "BILLS", "LEISURE", "HEALTH", "TRANSPORT", "OTHER");
        assertThat(starterKeys(categories, "INCOME")).containsExactly("SALARY", "FREELANCE", "GIFTS", "OTHER");
        assertThat(categories).allSatisfy(category -> {
            assertThat(UUID.fromString(category.get("id").asString()).version()).isEqualTo(7);
            assertThat(category.get("icon").asString()).isNotBlank();
            assertThat(category.get("colour").asString()).isNotBlank();
        });
    }

    @Test
    void theStarterCategoriesAreCreatedOnlyOnce() {
        assertThat(categoriesOf(ana)).isEqualTo(categoriesOf(ana));
    }

    @Test
    void parallelFirstRequestsCreateTheStarterCategoriesOnce() throws Exception {
        int calls = 8;
        var start = new CyclicBarrier(calls);
        var results = new ArrayList<Future<JsonNode>>();
        try (var executor = Executors.newFixedThreadPool(calls)) {
            for (int i = 0; i < calls; i++) {
                results.add(executor.submit(() -> {
                    start.await();
                    return categoriesOf(ana);
                }));
            }
        }

        var expected = categoriesOf(ana);
        assertThat(expected).hasSize(12);
        for (var result : results) {
            assertThat(result.get()).isEqualTo(expected);
        }
    }

    @Test
    void anotherUsersSpaceLooksLikeOneThatDoesNotExist() {
        categoriesOf(bruno);

        assertProblem(ana.get(bruno.space("/categories")), 404, "identity.space.not_found");
        assertProblem(ana.get("/api/spaces/" + UUID.randomUUID() + "/categories"), 404, "identity.space.not_found");
        assertProblem(ana.get("/api/spaces/not-an-id/categories"), 404, "identity.space.not_found");
    }

    private static JsonNode categoriesOf(TestApi.Person person) {
        return json(person.get(person.space("/categories")));
    }

    private static List<String> starterKeys(JsonNode categories, String kind) {
        return categories
                .valueStream()
                .filter(category -> category.get("kind").asString().equals(kind))
                .map(category -> category.get("starterKey").asString())
                .toList();
    }
}
