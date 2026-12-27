package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
@ExtendWith(OutputCaptureExtension.class)
class HouseholdExpenseIntegrationTests {

    @Autowired
    TestApi api;

    @Autowired
    JdbcClient jdbc;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private TestApi.Person carla;
    private String household;
    private String groceries;

    @BeforeEach
    void threePeopleLiveTogether() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        carla = api.signUp("carla");
        household = json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                .get("id")
                .asString();
        join(bruno, "Bruno");
        join(carla, "Carla");
        groceries = category(ana, "GROCERIES");
    }

    @Test
    void everyMemberSeesAnExpenseWithItsPayerItsSharesAndWhoAddedIt() {
        var response = add(bruno, Map.of("amount", "10", "payerId", ana.id()));

        assertThat(response).hasStatus(201);
        var added = json(response);
        assertThat(added.get("payerId").asString()).isEqualTo(ana.id());
        assertThat(added.get("addedBy").asString()).isEqualTo(bruno.id());
        assertThat(added.get("split").get("method").asString()).isEqualTo("EQUAL");
        assertThat(shares(added)).isEqualTo(Map.of(ana.id(), "3.34", bruno.id(), "3.33", carla.id(), "3.33"));
        assertThat(expenses(ana)).containsExactly(added);
        assertThat(expenses(carla)).containsExactly(added);
    }

    @Test
    void whatIsLeftOverGoesToThePayer() {
        var added = json(add(ana, Map.of("amount", "10", "payerId", carla.id())));

        assertThat(shares(added)).isEqualTo(Map.of(ana.id(), "3.33", bruno.id(), "3.33", carla.id(), "3.34"));
    }

    @Test
    void whatIsLeftOverGoesToWhoeverJoinedFirstWhenThePayerHasNoShare() {
        var added = json(add(ana, Map.of("amount", "0.05", "payerId", ana.id(), "split", equally(carla, bruno))));

        assertThat(shares(added)).isEqualTo(Map.of(bruno.id(), "0.03", carla.id(), "0.02"));
    }

    @ParameterizedTest
    @CsvSource({"JPY, 1000, 334, 333", "KWD, 1, 0.334, 0.333", "EUR, 0.01, 0.01, 0.00", "EUR, 9, 3.00, 3.00"})
    void sharesFollowTheSmallestUnitOfTheCurrency(String currency, String amount, String payers, String others) {
        var added = json(add(ana, Map.of("currency", currency, "amount", amount)));

        assertThat(shares(added)).isEqualTo(Map.of(ana.id(), payers, bruno.id(), others, carla.id(), others));
        assertThat(expenses(ana)).containsExactly(added);
        assertThat(sumOfShares(added)).isEqualByComparingTo(amount);
    }

    @Test
    void anyMemberCanChangeAndDeleteAnExpense() {
        var added = json(add(ana, Map.of("amount", "10")));

        var changed = json(bruno.put(
                uri(added),
                expense(Map.of("amount", "9.01", "payerId", bruno.id(), "split", equally(ana, bruno)), ana)));

        assertThat(changed.get("id")).isEqualTo(added.get("id"));
        assertThat(changed.get("addedBy").asString()).isEqualTo(ana.id());
        assertThat(changed.get("payerId").asString()).isEqualTo(bruno.id());
        assertThat(shares(changed)).isEqualTo(Map.of(ana.id(), "4.50", bruno.id(), "4.51"));
        assertThat(expenses(ana)).containsExactly(changed);

        assertThat(carla.delete(uri(added))).hasStatus(204);
        assertThat(expenses(ana)).isEmpty();
    }

    @Test
    void someoneWhoJoinsLaterSeesOldExpensesWithoutAShareInThem() {
        var added = json(add(ana, Map.of()));
        var diogo = api.signUp("diogo");

        join(diogo, "Diogo");

        assertThat(expenses(diogo)).containsExactly(added);
        assertThat(shares(added)).doesNotContainKey(diogo.id());
    }

    @Test
    void savingAgainStoresTheExpenseOnce() {
        var saveId = UUID.randomUUID();
        var first = json(add(ana, Map.of("saveId", saveId)));

        assertThat(json(add(ana, Map.of("saveId", saveId)))).isEqualTo(first);
        var corrected = json(add(ana, Map.of("saveId", saveId, "split", equally(ana, carla))));

        assertThat(corrected.get("id")).isEqualTo(first.get("id"));
        assertThat(shares(corrected)).containsOnlyKeys(ana.id(), carla.id());
        assertThat(expenses(ana)).containsExactly(corrected);
    }

    @Test
    void changesAtTheSameTimeNeverMixTheirShares() throws Exception {
        var added = json(add(ana, Map.of("amount", "10")));
        var changes = List.of(
                expense(Map.of("amount", "10", "payerId", bruno.id()), ana),
                expense(Map.of("amount", "10", "split", equally(ana, bruno)), ana),
                expense(Map.of("amount", "20", "split", equally(carla)), ana),
                expense(Map.of("amount", "7", "payerId", carla.id()), ana));
        var start = new CyclicBarrier(changes.size());
        var results = new ArrayList<Future<MvcTestResult>>();
        try (var executor = Executors.newFixedThreadPool(changes.size())) {
            for (var change : changes) {
                results.add(executor.submit(() -> {
                    start.await();
                    return bruno.put(uri(added), change);
                }));
            }
        }

        var answers = new ArrayList<JsonNode>();
        for (var result : results) {
            answers.add(json(result.get()));
        }
        assertThat(expenses(ana)).singleElement().isIn(answers);
    }

    @Test
    void changingAnExpenseWhileItIsDeletedNeverFails() throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 40; i++) {
                var added = json(add(ana, Map.of("amount", "10")));
                var change = expense(Map.of("amount", "20"), ana);
                var start = new CyclicBarrier(2);
                var changed = executor.submit(() -> {
                    start.await();
                    return ana.put(uri(added), change);
                });
                var deleted = executor.submit(() -> {
                    start.await();
                    return bruno.delete(uri(added));
                });

                assertThat(deleted.get()).hasStatus(204);
                assertThat(changed.get().getResponse().getStatus()).isIn(200, 404);
            }
        }
        assertThat(expenses(ana)).isEmpty();
    }

    @Test
    void anExpenseNeedsAPayerAndASplitBetweenMembers() {
        var stranger = api.signUp("stranger");

        assertProblem(add(ana, without("payerId")), 400, "finance.entry.payer_missing");
        assertProblem(add(ana, Map.of("payerId", stranger.id())), 400, "finance.entry.payer_not_member");
        assertProblem(add(ana, without("split")), 400, "finance.entry.split_missing");
        assertProblem(
                add(ana, Map.of("split", Map.of("memberIds", List.of(ana.id())))), 400, "finance.entry.split_missing");
        assertProblem(add(ana, Map.of("split", equally())), 400, "finance.entry.split_empty");
        assertProblem(add(ana, Map.of("split", equally(ana, stranger))), 400, "finance.entry.split_not_member");
        assertThat(expenses(ana)).isEmpty();
    }

    @Test
    void anExpenseCanBeSplitByExactAmounts() {
        var added = json(add(ana, Map.of("amount", "10", "split", byAmounts(ana, "2.5", bruno, "7.50", carla, "0"))));

        assertThat(added.get("split").get("method").asString()).isEqualTo("EXACT");
        assertThat(shares(added)).isEqualTo(Map.of(ana.id(), "2.50", bruno.id(), "7.50"));
        assertThat(percentages(added)).isEmpty();
        assertThat(expenses(bruno)).containsExactly(added);
    }

    @Test
    void anExpenseCanBeSplitByPercentagesAndKeepsThem() {
        var added =
                json(add(ana, Map.of("amount", "10", "split", byPercentages(ana, "60", bruno, "40.0", carla, "0"))));

        assertThat(added.get("split").get("method").asString()).isEqualTo("PERCENTAGE");
        assertThat(shares(added)).isEqualTo(Map.of(ana.id(), "6.00", bruno.id(), "4.00"));
        assertThat(percentages(added)).isEqualTo(Map.of(ana.id(), "60", bruno.id(), "40"));
        assertThat(expenses(bruno)).containsExactly(added);

        var changed = json(bruno.put(
                uri(added), expense(Map.of("amount", "25", "split", byPercentages(ana, "60", bruno, "40")), ana)));

        assertThat(shares(changed)).isEqualTo(Map.of(ana.id(), "15.00", bruno.id(), "10.00"));
        assertThat(percentages(changed)).isEqualTo(percentages(added));

        var equal = json(bruno.put(uri(added), expense(Map.of("amount", "9"), ana)));

        assertThat(percentages(equal)).isEmpty();
        assertThat(expenses(ana)).containsExactly(equal);
    }

    @Test
    void whatPercentagesLeaveOverGoesToThePayerOrToWhoeverJoinedFirst() {
        var thirds = byPercentages(carla, "33.34", bruno, "33.33", ana, "33.33");
        var payerHasShare = json(add(ana, Map.of("amount", "10", "payerId", bruno.id(), "split", thirds)));
        var payerHasNone = json(add(
                ana, Map.of("amount", "0.05", "payerId", ana.id(), "split", byPercentages(carla, "50", bruno, "50"))));

        assertThat(shares(payerHasShare)).isEqualTo(Map.of(ana.id(), "3.33", bruno.id(), "3.34", carla.id(), "3.33"));
        assertThat(shares(payerHasNone)).isEqualTo(Map.of(bruno.id(), "0.03", carla.id(), "0.02"));
    }

    @Test
    void aSplitMustAddUpAndOnlyHaveValidShares() {
        var stranger = api.signUp("stranger");
        var twice = Map.of(
                "method",
                "EXACT",
                "shares",
                List.of(Map.of("memberId", ana.id(), "amount", "5"), Map.of("memberId", ana.id(), "amount", "5")));

        assertRefused(byAmounts(ana, "5", bruno, "4.99"), "finance.entry.split_not_adding_up");
        assertRefused(byAmounts(ana, "5", bruno, "5.01"), "finance.entry.split_not_adding_up");
        assertRefused(byPercentages(ana, "60", bruno, "39.99"), "finance.entry.split_not_adding_up");
        assertRefused(byPercentages(ana, "60", bruno, "41"), "finance.entry.split_not_adding_up");
        assertRefused(byAmounts(ana, "11", bruno, "-1"), "finance.entry.split_share_invalid");
        assertRefused(byPercentages(ana, "101", bruno, "-1"), "finance.entry.split_share_invalid");
        assertRefused(byPercentages(ana, "33.333", bruno, "66.667"), "finance.entry.split_share_invalid");
        assertRefused(byPercentages(ana, "1e999999999", bruno, "1"), "finance.entry.split_share_invalid");
        assertRefused(byAmounts(ana, "1e999999999", bruno, "1"), "money.amount.too_large");
        assertRefused(byAmounts(ana, "4.995", bruno, "5.005"), "money.amount.too_many_decimals");
        assertRefused(twice, "finance.entry.split_share_invalid");
        assertRefused(byAmounts(ana, "0", bruno, "0"), "finance.entry.split_empty");
        assertRefused(Map.of("method", "PERCENTAGE"), "finance.entry.split_empty");
        assertRefused(byAmounts(ana, "5", stranger, "5"), "finance.entry.split_not_member");
        assertRefused(byPercentages(ana, "50", stranger, "50"), "finance.entry.split_not_member");
        assertThat(expenses(ana)).isEmpty();
    }

    @Test
    void aPersonalSpaceHasNoSplits() {
        var body = expense(Map.of("categoryId", ana.category("EXPENSE", "GROCERIES")), ana);

        assertProblem(ana.post(ana.space("/entries"), body), 400, "finance.entry.split_not_in_household");
        body.remove("split");
        body.remove("payerId");
        var personal = json(ana.post(ana.space("/entries"), body));

        assertThat(personal.get("split").isNull()).isTrue();
        assertThat(personal.get("payerId").isNull()).isTrue();
        assertThat(personal.get("addedBy").isNull()).isTrue();
    }

    @Test
    void itRecordsNoIncomes() {
        assertProblem(add(ana, Map.of("kind", "INCOME")), 400, "finance.entry.household_income");
        assertProblem(
                ana.post(space("/categories"), newCategory("INCOME", "Rent")),
                400,
                "finance.category.household_income");
    }

    @Test
    void itHasItsOwnExpenseCategoriesThatAnyMemberCanChange() {
        var starters = categories(carla);
        assertThat(starters)
                .hasSize(8)
                .allMatch(category -> category.get("kind").asString().equals("EXPENSE"));

        assertThat(bruno.post(space("/categories"), newCategory("EXPENSE", "Cleaning")))
                .hasStatus(201);
        assertThat(carla.put(
                        space("/categories/" + groceries), Map.of("name", "Food", "icon", "PIZZA", "colour", "RED")))
                .hasStatusOk();

        assertThat(names(categories(ana))).contains("Cleaning", "Food");
        var personal = json(ana.get(ana.space("/categories"))).valueStream().toList();
        assertThat(names(personal)).doesNotContain("Cleaning", "Food");
        assertProblem(
                add(ana, Map.of("categoryId", ana.category("EXPENSE", "GROCERIES"))),
                404,
                "finance.category.not_found");
    }

    @Test
    void suggestionsComeFromWhatTheHouseholdUsedBefore() {
        add(ana, Map.of("counterparty", "Mercado Azul"));

        assertThat(json(bruno.get(space("/counterparties")))).singleElement().satisfies(known -> {
            assertThat(known.get("name").asString()).isEqualTo("Mercado Azul");
            assertThat(known.get("categoryId").asString()).isEqualTo(groceries);
        });
        assertThat(json(ana.get(ana.space("/counterparties")))).isEmpty();
    }

    @Test
    void otherUsersCanNeitherSeeNorChangeAnything() {
        var added = json(add(ana, Map.of()));

        assertNoAccess(api.signUp("stranger"), added);
        assertThat(expenses(ana)).containsExactly(added);
    }

    @Test
    void aFormerMemberCanNeitherSeeNorChangeAnything() {
        var added = json(add(ana, Map.of()));

        remove(bruno);

        assertNoAccess(bruno, added);
        assertProblem(add(ana, Map.of("payerId", bruno.id())), 400, "finance.entry.payer_not_member");
        assertProblem(add(ana, Map.of("split", equally(ana, bruno))), 400, "finance.entry.split_not_member");
        assertThat(expenses(ana)).containsExactly(added);
    }

    @Test
    void membersNeverSeeEachOthersPersonalData() {
        var body =
                expense(Map.of("categoryId", ana.category("EXPENSE", "GROCERIES"), "counterparty", "Secret Shop"), ana);
        body.remove("split");
        body.remove("payerId");
        var personal = json(ana.post(ana.space("/entries"), body));
        var id = personal.get("id").asString();

        assertProblem(bruno.get(ana.space("/entries")), 404, "identity.space.not_found");
        assertProblem(bruno.get(ana.space("/categories")), 404, "identity.space.not_found");
        assertProblem(bruno.delete(space("/entries/" + id)), 404, "finance.entry.not_found");
        assertThat(expenses(bruno)).isEmpty();
        assertThat(json(bruno.get(space("/counterparties")))).isEmpty();
    }

    @Test
    void onlySharesOfHouseholdExpensesAreInThePersonalSpace() {
        add(ana, Map.of());

        var personal = json(ana.get(ana.space("/entries")));
        assertThat(personal.get("entries")).isEmpty();
        assertThat(personal.get("shares")).hasSize(1);
    }

    @Test
    void theSummaryCountsFullAmountsForEachCurrency() {
        var bills = category(ana, "BILLS");
        add(ana, Map.of("amount", "10"));
        add(bruno, Map.of("amount", "20.50", "payerId", carla.id(), "split", equally(bruno, carla)));
        add(carla, Map.of("amount", "100", "categoryId", bills, "date", "2026-11-30"));
        add(carla, Map.of("amount", "7", "currency", "GBP"));

        assertThat(spentIn(ana, "2026-12")).isEqualTo(Map.of("EUR", "30.50", "GBP", "7.00"));
        assertThat(spentIn(bruno, "2026")).isEqualTo(Map.of("EUR", "130.50", "GBP", "7.00"));
        assertThat(json(ana.get(space("/summary?period=2026")))
                        .get("categories")
                        .valueStream())
                .extracting(
                        total -> total.get("categoryId").asString(),
                        total -> total.get("currency").asString(),
                        total -> total.get("amount").asString())
                .containsExactly(
                        tuple(bills, "EUR", "100.00"),
                        tuple(groceries, "EUR", "30.50"),
                        tuple(groceries, "GBP", "7.00"));
    }

    @Test
    void theListCanBeLimitedToAPeriodAndACategory() {
        var bills = category(ana, "BILLS");
        add(ana, Map.of());
        add(ana, Map.of("categoryId", bills, "date", "2026-11-30"));
        var wanted = json(add(ana, Map.of("categoryId", bills)));

        var found = json(bruno.get(space("/entries?period=2026-12&categoryId=" + bills)));

        assertThat(found.get("entries")).containsExactly(wanted);
    }

    @Test
    void theHouseholdSummaryHasFullAmountsAndThePersonalOneOnlyShares() {
        add(ana, Map.of("amount", "10"));
        var personal = expense(Map.of("amount", "3", "categoryId", ana.category("EXPENSE", "GROCERIES")), ana);
        personal.remove("split");
        personal.remove("payerId");
        assertThat(ana.post(ana.space("/entries"), personal)).hasStatus(201);

        assertThat(spentIn(ana, "2026-12")).isEqualTo(Map.of("EUR", "10.00"));
        assertThat(spent(json(ana.get(ana.space("/summary?period=2026-12"))))).isEqualTo(Map.of("EUR", "6.34"));
    }

    @Test
    void nothingPrivateIsLogged(CapturedOutput output) {
        add(ana, Map.of("counterparty", "Secret Shop", "description", "Secret gift", "amount", "987.65"));
        add(ana, Map.of("counterparty", "Secret Shop", "amount", "987.65", "split", equally()));

        assertThat(output).doesNotContain("Secret").doesNotContain("987.65");
    }

    private void assertNoAccess(TestApi.Person person, JsonNode expense) {
        var body = expense(Map.of(), ana);
        assertProblem(person.get(space("/entries")), 404, "identity.space.not_found");
        assertProblem(person.get(uri(expense)), 404, "identity.space.not_found");
        assertProblem(person.get(space("/categories")), 404, "identity.space.not_found");
        assertProblem(person.get(space("/counterparties")), 404, "identity.space.not_found");
        assertProblem(person.post(space("/entries"), body), 404, "identity.space.not_found");
        assertProblem(person.put(uri(expense), body), 404, "identity.space.not_found");
        assertProblem(person.delete(uri(expense)), 404, "identity.space.not_found");
        assertProblem(person.get(space("/summary?period=2026-12")), 404, "identity.space.not_found");
        assertProblem(
                person.post(space("/categories"), newCategory("EXPENSE", "Pets")), 404, "identity.space.not_found");
        assertProblem(
                person.put(space("/categories/" + groceries), newCategory("EXPENSE", "Pets")),
                404,
                "identity.space.not_found");
        assertProblem(person.delete(space("/categories/" + groceries)), 404, "identity.space.not_found");
        var elsewhere = person.space("/entries/" + expense.get("id").asString());
        assertProblem(person.delete(elsewhere), 404, "finance.entry.not_found");
    }

    /** Leaving is not possible yet. */
    private void remove(TestApi.Person member) {
        for (var table : List.of("household_member", "membership")) {
            jdbc.sql("delete from " + table + " where user_id = :user and space_id = :space")
                    .param("user", UUID.fromString(member.id()))
                    .param("space", UUID.fromString(household))
                    .update();
        }
    }

    private void join(TestApi.Person person, String displayName) {
        var secret =
                json(ana.post(space("/invitations"), Map.of())).get("secret").asString();
        assertThat(person.post("/api/invitations/join", Map.of("secret", secret, "displayName", displayName)))
                .hasStatusOk();
    }

    private MvcTestResult add(TestApi.Person person, Map<String, Object> changes) {
        return person.post(space("/entries"), expense(changes, person));
    }

    private Map<String, Object> expense(Map<String, Object> changes, TestApi.Person payer) {
        var expense = new HashMap<String, Object>(Map.of(
                "kind",
                "EXPENSE",
                "amount",
                "12.5",
                "currency",
                "EUR",
                "date",
                "2026-12-19",
                "categoryId",
                groceries,
                "saveId",
                UUID.randomUUID(),
                "payerId",
                payer.id(),
                "split",
                equally(ana, bruno, carla)));
        expense.putAll(changes);
        return expense;
    }

    private static Map<String, Object> without(String field) {
        var change = new HashMap<String, Object>();
        change.put(field, null);
        return change;
    }

    private static Map<String, Object> equally(TestApi.Person... people) {
        return Map.of(
                "method",
                "EQUAL",
                "memberIds",
                Arrays.stream(people).map(TestApi.Person::id).toList());
    }

    private static Map<String, Object> byAmounts(TestApi.Person one, String first, TestApi.Person two, String second) {
        return split("EXACT", "amount", Map.of(one, first, two, second));
    }

    private static Map<String, Object> byAmounts(
            TestApi.Person one, String first, TestApi.Person two, String second, TestApi.Person three, String third) {
        return split("EXACT", "amount", Map.of(one, first, two, second, three, third));
    }

    private static Map<String, Object> byPercentages(
            TestApi.Person one, String first, TestApi.Person two, String second) {
        return split("PERCENTAGE", "percentage", Map.of(one, first, two, second));
    }

    private static Map<String, Object> byPercentages(
            TestApi.Person one, String first, TestApi.Person two, String second, TestApi.Person three, String third) {
        return split("PERCENTAGE", "percentage", Map.of(one, first, two, second, three, third));
    }

    private static Map<String, Object> split(String method, String field, Map<TestApi.Person, String> values) {
        return Map.of(
                "method",
                method,
                "shares",
                values.entrySet().stream()
                        .map(share -> Map.of("memberId", share.getKey().id(), field, share.getValue()))
                        .toList());
    }

    private void assertRefused(Map<String, Object> split, String code) {
        assertProblem(add(ana, Map.of("amount", "10", "split", split)), 400, code);
    }

    private static Map<String, Object> newCategory(String kind, String name) {
        return Map.of("saveId", UUID.randomUUID(), "kind", kind, "name", name, "icon", "HOME", "colour", "RED");
    }

    private static Map<String, String> shares(JsonNode expense) {
        return expense.get("split")
                .get("shares")
                .valueStream()
                .collect(Collectors.toMap(
                        share -> share.get("memberId").asString(),
                        share -> share.get("amount").asString()));
    }

    private static Map<String, String> percentages(JsonNode expense) {
        return expense.get("split")
                .get("shares")
                .valueStream()
                .filter(share -> !share.get("percentage").isNull())
                .collect(Collectors.toMap(
                        share -> share.get("memberId").asString(),
                        share -> share.get("percentage").asString()));
    }

    private static BigDecimal sumOfShares(JsonNode expense) {
        return shares(expense).values().stream().map(BigDecimal::new).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private Map<String, String> spentIn(TestApi.Person member, String period) {
        return spent(json(member.get(space("/summary?period=" + period))));
    }

    private static Map<String, String> spent(JsonNode summary) {
        return summary.get("totals")
                .valueStream()
                .collect(Collectors.toMap(
                        total -> total.get("currency").asString(),
                        total -> total.get("spent").asString()));
    }

    private List<JsonNode> expenses(TestApi.Person member) {
        return json(member.get(space("/entries"))).get("entries").valueStream().toList();
    }

    private List<JsonNode> categories(TestApi.Person member) {
        return json(member.get(space("/categories"))).valueStream().toList();
    }

    private static List<String> names(List<JsonNode> categories) {
        return categories.stream()
                .map(category -> category.get("name").asString(""))
                .toList();
    }

    private String category(TestApi.Person member, String starterKey) {
        return categories(member).stream()
                .filter(category -> category.get("starterKey").asString().equals(starterKey))
                .findFirst()
                .orElseThrow()
                .get("id")
                .asString();
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }

    private String uri(JsonNode expense) {
        return space("/entries/" + expense.get("id").asString());
    }
}
