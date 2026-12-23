package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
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

    @Test
    void aNewCategoryComesAfterTheStartersAndBeforeOther() {
        var pets = json(create(Map.of("name", "  Pets ", "icon", "PAW", "colour", "RED")));
        var travel = json(create(Map.of("name", "Travel")));

        assertThat(pets.get("name").asString()).isEqualTo("Pets");
        assertThat(pets.get("kind").asString()).isEqualTo("EXPENSE");
        assertThat(pets.get("starterKey").isNull()).isTrue();
        assertThat(pets.get("icon").asString()).isEqualTo("PAW");
        assertThat(pets.get("colour").asString()).isEqualTo("RED");
        assertThat(pets.get("archived").asBoolean()).isFalse();
        var expenses = categoriesOf(ana)
                .valueStream()
                .filter(category -> category.get("kind").asString().equals("EXPENSE"))
                .toList();
        assertThat(expenses.subList(7, 9)).containsExactly(pets, travel);
        assertThat(expenses.getLast().get("starterKey").asString()).isEqualTo("OTHER");
    }

    @Test
    void aCategoryCanBeCreatedBeforeTheStartersExist() {
        create(Map.of());

        assertThat(categoriesOf(ana)).hasSize(13);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CIGARETTE", "BABY"})
    void aCategoryCanUseOurOwnIcons(String icon) {
        assertThat(json(create(Map.of("icon", icon))).get("icon").asString()).isEqualTo(icon);
    }

    @Test
    void aRenamedStarterKeepsItsKey() {
        var groceries = ana.category("EXPENSE", "GROCERIES");

        var changed = ana.put(
                ana.space("/categories/" + groceries), Map.of("name", "Food", "icon", "GIFT", "colour", "BLUE"));

        assertThat(json(changed).get("name").asString()).isEqualTo("Food");
        var found = find(ana, groceries);
        assertThat(found).isEqualTo(json(changed));
        assertThat(found.get("starterKey").asString()).isEqualTo("GROCERIES");
        assertThat(found.get("icon").asString()).isEqualTo("GIFT");
        assertThat(found.get("colour").asString()).isEqualTo("BLUE");
    }

    @Test
    void aStarterCanChangeItsColourWithoutGettingAName() {
        var groceries = ana.category("EXPENSE", "GROCERIES");

        json(ana.put(ana.space("/categories/" + groceries), Map.of("icon", "CART", "colour", "RED")));

        assertThat(find(ana, groceries).get("name").isNull()).isTrue();
    }

    @Test
    void theKindNeverChanges() {
        var groceries = ana.category("EXPENSE", "GROCERIES");

        ana.put(
                ana.space("/categories/" + groceries),
                Map.of("name", "Food", "kind", "INCOME", "icon", "CART", "colour", "RED"));

        assertThat(find(ana, groceries).get("kind").asString()).isEqualTo("EXPENSE");
    }

    @Test
    void anArchivedCategoryStaysOnOldEntriesButCannotBeUsedForNewOnes() {
        var groceries = ana.category("EXPENSE", "GROCERIES");
        assertThat(ana.post(ana.space("/entries"), entry(groceries))).hasStatus(201);

        assertThat(ana.delete(ana.space("/categories/" + groceries))).hasStatus(204);
        assertThat(ana.delete(ana.space("/categories/" + groceries))).hasStatus(204);

        assertThat(find(ana, groceries).get("archived").asBoolean()).isTrue();
        var entries = json(ana.get(ana.space("/entries?period=2026-12"))).get("entries");
        assertThat(entries.get(0).get("categoryId").asString()).isEqualTo(groceries);
        assertProblem(ana.post(ana.space("/entries"), entry(groceries)), 400, "finance.entry.category_archived");
    }

    @ParameterizedTest
    @ValueSource(strings = {"EXPENSE", "INCOME"})
    void otherCanBeRenamedButNotArchived(String kind) {
        var other = ana.category(kind, "OTHER");

        json(ana.put(ana.space("/categories/" + other), Map.of("name", "Misc", "icon", "DOTS", "colour", "GREY")));

        assertProblem(ana.delete(ana.space("/categories/" + other)), 400, "finance.category.other_cannot_be_archived");
        assertThat(find(ana, other).get("archived").asBoolean()).isFalse();
    }

    @ParameterizedTest
    @CsvSource({
        "name, '  ', finance.category.name_missing",
        "name, , finance.category.name_missing",
        "name, This name is far too long for a small tile, finance.category.name_too_long",
        "kind, , finance.category.kind_missing",
        "icon, , finance.category.icon_missing",
        "colour, , finance.category.colour_missing"
    })
    void brokenRulesHaveAStableCode(String field, String value, String code) {
        var change = new HashMap<String, Object>();
        change.put(field, value);

        assertProblem(create(change), 400, code);
    }

    @Test
    void aNameOfInvisibleNullCharactersIsMissing() {
        assertProblem(create(Map.of("name", "\0")), 400, "finance.category.name_missing");
    }

    @Test
    void savingAgainStoresTheCategoryOnceWithTheLatestDetails() {
        var saveId = UUID.randomUUID();
        var first = json(create(Map.of("saveId", saveId)));

        assertThat(json(create(Map.of("saveId", saveId)))).isEqualTo(first);

        var corrected = json(create(Map.of("saveId", saveId, "name", "Cats")));
        assertThat(corrected.get("id")).isEqualTo(first.get("id"));
        assertThat(corrected.get("name").asString()).isEqualTo("Cats");
        assertThat(categoriesOf(ana)).hasSize(13).contains(corrected);
    }

    @Test
    void savingTwiceAtTheSameTimeStoresTheCategoryOnce() throws Exception {
        int calls = 4;
        var body = category(Map.of());
        var start = new CyclicBarrier(calls);
        var results = new ArrayList<Future<MvcTestResult>>();
        try (var executor = Executors.newFixedThreadPool(calls)) {
            for (int i = 0; i < calls; i++) {
                results.add(executor.submit(() -> {
                    start.await();
                    return ana.post(ana.space("/categories"), body);
                }));
            }
        }

        var ids = new HashSet<JsonNode>();
        for (var result : results) {
            ids.add(json(result.get()).get("id"));
        }
        assertThat(ids).hasSize(1);
        assertThat(categoriesOf(ana)).hasSize(13);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "nonsense"})
    void aNewCategoryNeedsAValidSaveId(String saveId) {
        var change = new HashMap<String, Object>();
        change.put("saveId", saveId);

        assertProblem(create(change), 400, "finance.save_id.invalid");
    }

    @Test
    void aSaveIdFromAnotherSpaceMeansNothing() {
        var saveId = UUID.randomUUID();
        var pets = json(create(Map.of("saveId", saveId)));

        var brunos = json(bruno.post(bruno.space("/categories"), category(Map.of("saveId", saveId, "name", "Mine"))));

        assertThat(brunos.get("id")).isNotEqualTo(pets.get("id"));
        assertThat(find(ana, pets.get("id").asString())).isEqualTo(pets);
    }

    @Test
    void anotherUsersCategoriesCannotBeCreatedChangedOrArchived() {
        var groceries = bruno.category("EXPENSE", "GROCERIES");
        var before = categoriesOf(bruno);
        var change = Map.of("name", "Mine", "icon", "CART", "colour", "RED");

        assertProblem(ana.post(bruno.space("/categories"), category(Map.of())), 404, "identity.space.not_found");
        for (var space : List.of(ana, bruno)) {
            var code = space == ana ? "finance.category.not_found" : "identity.space.not_found";
            assertProblem(ana.put(space.space("/categories/" + groceries), change), 404, code);
            assertProblem(ana.delete(space.space("/categories/" + groceries)), 404, code);
        }
        assertThat(categoriesOf(bruno)).isEqualTo(before);
    }

    private MvcTestResult create(Map<String, Object> changes) {
        return ana.post(ana.space("/categories"), category(changes));
    }

    private static Map<String, Object> category(Map<String, Object> changes) {
        var category =
                new HashMap<String, Object>(Map.of("kind", "EXPENSE", "name", "Pets", "icon", "PAW", "colour", "RED"));
        category.put("saveId", UUID.randomUUID());
        category.putAll(changes);
        return category;
    }

    private static Map<String, Object> entry(String categoryId) {
        return Map.of(
                "kind",
                "EXPENSE",
                "amount",
                "5",
                "currency",
                "EUR",
                "date",
                "2026-12-10",
                "categoryId",
                categoryId,
                "saveId",
                UUID.randomUUID());
    }

    private static JsonNode find(TestApi.Person person, String id) {
        return categoriesOf(person)
                .valueStream()
                .filter(category -> category.get("id").asString().equals(id))
                .findFirst()
                .orElseThrow();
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
