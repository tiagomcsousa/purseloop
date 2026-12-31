package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.category.Category;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.entry.Entry;
import io.github.tiagomcsousa.purseloop.finance.internal.domain.overview.OwnShare;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Map;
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

    @Test
    void aQueryWithoutAUserConditionFindsOnlyTheUsersOwnShares() {
        var expense = shareOneExpense();

        assertThat(strings(json(ana.get("/test/shares")))).containsExactly(expense + " 7.00");
        assertThat(strings(json(bruno.get("/test/shares")))).containsExactly(expense + " 3.00");
        assertThat(json(api.signUp("carla").get("/test/shares"))).isEmpty();
    }

    @Test
    void loadingAShareByIdFindsOnlyTheUsersOwn() {
        var share = "/test/shares/" + shareOneExpense();

        assertThat(json(ana.get(share)).asString()).endsWith(" 7.00");
        assertThat(json(bruno.get(share)).asString()).endsWith(" 3.00");
        assertThat(api.signUp("carla").get(share)).hasStatus(404);
    }

    @Test
    void ownSharesHaveNoAccessToTheExpenseOnceTheUserHasLeft() {
        var expense = shareOneExpense();
        var household = "/api/spaces/"
                + json(bruno.get("/api/me")).get("spaces").get(1).get("id").asString();
        var settled = Map.of(
                "saveId",
                UUID.randomUUID(),
                "fromId",
                bruno.id(),
                "toId",
                ana.id(),
                "amount",
                "3",
                "currency",
                "EUR",
                "date",
                "2026-12-19");
        assertThat(bruno.post(household + "/transfers", settled)).hasStatus(201);
        assertThat(bruno.delete(household + "/members/" + bruno.id())).hasStatus(204);

        assertThat(strings(json(bruno.get("/test/shares")))).containsExactly(expense + " 3.00");
        assertThat(json(bruno.get("/test/entries"))).isEmpty();
        assertThat(strings(json(ana.get("/test/entries")))).containsExactly(expense);
    }

    /** Of 10, with 7 for Ana and 3 for Bruno. */
    private String shareOneExpense() {
        var household = "/api/spaces/"
                + json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                        .get("id")
                        .asString();
        var secret = json(ana.post(household + "/invitations", Map.of()))
                .get("secret")
                .asString();
        assertThat(bruno.post("/api/invitations/join", Map.of("secret", secret, "displayName", "Bruno")))
                .hasStatusOk();
        var shares =
                List.of(Map.of("memberId", ana.id(), "amount", "7"), Map.of("memberId", bruno.id(), "amount", "3"));
        return json(ana.post(
                        household + "/entries",
                        Map.of(
                                "saveId",
                                UUID.randomUUID(),
                                "kind",
                                "EXPENSE",
                                "amount",
                                "10",
                                "currency",
                                "EUR",
                                "date",
                                "2026-12-19",
                                "categoryId",
                                ids(json(ana.get(household + "/categories"))).getFirst(),
                                "payerId",
                                ana.id(),
                                "split",
                                Map.of("method", "EXACT", "shares", shares))))
                .get("id")
                .asString();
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

        @GetMapping("/test/shares")
        List<String> allShares() {
            return entityManager.createQuery("select s from OwnShare s", OwnShare.class).getResultList().stream()
                    .map(UnscopedController::describe)
                    .toList();
        }

        @GetMapping("/test/shares/{id}")
        ResponseEntity<String> oneShare(@PathVariable UUID id) {
            var share = entityManager.find(OwnShare.class, id);
            return share == null ? ResponseEntity.notFound().build() : ResponseEntity.ok("\"" + describe(share) + "\"");
        }

        @GetMapping("/test/entries")
        List<UUID> allEntries() {
            return entityManager.createQuery("select e from Entry e", Entry.class).getResultList().stream()
                    .map(Entry::id)
                    .toList();
        }

        private static String describe(OwnShare share) {
            return share.entryId() + " " + share.money().amount();
        }

        @GetMapping("/test/categories/{id}")
        ResponseEntity<UUID> one(@PathVariable UUID id) {
            var category = entityManager.find(Category.class, id);
            return category == null ? ResponseEntity.notFound().build() : ResponseEntity.ok(category.id());
        }
    }
}
