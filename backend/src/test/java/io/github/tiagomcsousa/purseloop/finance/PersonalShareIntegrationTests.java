package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class PersonalShareIntegrationTests {

    private static final String DAY = "2026-12-19";

    @Autowired
    TestApi api;

    @Autowired
    JdbcClient jdbc;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String household;
    private String groceries;

    @BeforeEach
    void twoPeopleLiveTogether() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        household = json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                .get("id")
                .asString();
        var secret =
                json(ana.post(space("/invitations"), Map.of())).get("secret").asString();
        assertThat(bruno.post("/api/invitations/join", Map.of("secret", secret, "displayName", "Bruno")))
                .hasStatusOk();
        groceries = householdCategory("GROCERIES");
    }

    @Test
    void theListHasOnlyWhatTheUserMayKnowOfAnExpense() {
        var expense =
                share(Map.of("amount", "10.01", "counterparty", "Mercado Azul", "description", "Dinner"), ana, bruno);

        var share = shares(bruno).getFirst();

        assertThat(share.propertyNames())
                .containsExactlyInAnyOrder(
                        "entryId",
                        "spaceId",
                        "amount",
                        "currency",
                        "date",
                        "categoryId",
                        "householdCategory",
                        "counterparty",
                        "description");
        assertThat(share.get("entryId")).isEqualTo(expense.get("id"));
        assertThat(share.get("spaceId").asString()).isEqualTo(household);
        assertThat(share.get("amount").asString()).isEqualTo("5.00");
        assertThat(share.get("currency").asString()).isEqualTo("EUR");
        assertThat(share.get("date").asString()).isEqualTo(DAY);
        assertThat(share.get("counterparty").asString()).isEqualTo("Mercado Azul");
        assertThat(share.get("description").asString()).isEqualTo("Dinner");
        assertThat(amounts(shares(ana))).containsExactly("5.01");
        assertThat(json(bruno.get(bruno.space("/entries"))).toString())
                .doesNotContain(ana.id())
                .doesNotContain("10.01")
                .doesNotContain("5.01");
    }

    @Test
    void someoneWithoutAShareSeesNothingEvenAsThePayer() {
        share(Map.of("amount", "10"), bruno);
        share(Map.of("amount", "0.01", "payerId", bruno.id()), ana, bruno);

        assertThat(shares(ana)).isEmpty();
        assertThat(spent(ana, "2026-12")).isEmpty();
        assertThat(shares(api.signUp("stranger"))).isEmpty();
    }

    @Test
    void theHouseholdsOwnListHasNoShares() {
        share(Map.of(), ana, bruno);

        assertThat(json(ana.get(space("/entries"))).get("shares")).isEmpty();
    }

    @Test
    void aShareFollowsItsExpense() {
        var expense = share(Map.of("amount", "10"), ana, bruno);

        assertThat(ana.put(uri(expense), expense(Map.of("amount", "30"), ana, bruno)))
                .hasStatusOk();
        assertThat(amounts(shares(bruno))).containsExactly("15.00");
        assertThat(spent(bruno, "2026-12")).isEqualTo(Map.of("EUR", "15.00"));

        assertThat(ana.put(uri(expense), expense(Map.of("amount", "30"), ana))).hasStatusOk();
        assertThat(shares(bruno)).isEmpty();
        assertThat(amounts(shares(ana))).containsExactly("30.00");

        assertThat(bruno.delete(uri(expense))).hasStatus(204);
        assertThat(shares(ana)).isEmpty();
        assertThat(spent(ana, "2026-12")).isEmpty();
    }

    @Test
    void membersCanOpenTheExpenseOfAShare() {
        var expense = share(Map.of(), ana, bruno);

        assertThat(json(bruno.get(uri(expense)))).isEqualTo(expense);
        assertProblem(bruno.get(space("/entries/" + UUID.randomUUID())), 404, "finance.entry.not_found");
        var elsewhere = bruno.space("/entries/" + expense.get("id").asString());
        assertProblem(bruno.get(elsewhere), 404, "finance.entry.not_found");
        assertProblem(api.signUp("stranger").get(uri(expense)), 404, "identity.space.not_found");
    }

    @Test
    void aFormerMemberKeepsTheirSharesButCannotOpenTheExpenseOrSeeTransfers() {
        var expense = share(Map.of("amount", "10"), ana, bruno);
        transfer(bruno, ana, DAY);
        assertThat(transfers(bruno)).hasSize(1);

        removeBruno();

        assertThat(amounts(shares(bruno))).containsExactly("5.00");
        assertThat(spent(bruno, "2026-12")).isEqualTo(Map.of("EUR", "5.00"));
        assertThat(transfers(bruno)).isEmpty();
        assertProblem(bruno.get(uri(expense)), 404, "identity.space.not_found");
        var elsewhere = bruno.space("/entries/" + expense.get("id").asString());
        assertProblem(bruno.get(elsewhere), 404, "finance.entry.not_found");
        assertProblem(bruno.put(elsewhere, expense(Map.of(), bruno)), 404, "finance.entry.not_found");
        assertProblem(bruno.delete(elsewhere), 404, "finance.entry.not_found");
    }

    @Test
    void theListHasTheUsersOwnTransfersWhichNeverCount() {
        var carla = join("Carla");
        var made = transfer(ana, bruno, DAY);
        var received = transfer(bruno, ana, DAY);
        transfer(bruno, carla, DAY);

        assertThat(transfers(ana)).containsExactly(received, made);
        assertThat(json(ana.get(ana.space("/entries?period=2026-11"))).get("transfers"))
                .isEmpty();
        assertThat(json(ana.get(ana.space("/entries?categoryId=" + ana.category("EXPENSE", "GROCERIES"))))
                        .get("transfers"))
                .isEmpty();
        assertThat(spent(ana, "2026-12")).isEmpty();
    }

    @Test
    void ownTransfersWithTheSharedAccountAreListedAndNeverCount() {
        assertThat(ana.put(space("/shared-account"), Map.of("enabled", true))).hasStatusOk();
        var added = withSharedAccount("fromId", ana, "toSharedAccount");
        var takenOut = withSharedAccount("toId", ana, "fromSharedAccount");
        var brunos = withSharedAccount("fromId", bruno, "toSharedAccount");

        assertThat(transfers(ana)).containsExactly(takenOut, added);
        assertThat(transfers(bruno)).containsExactly(brunos);
        assertThat(spent(ana, "2026-12")).isEmpty();
    }

    @Test
    void aShareCountsWhenTheSharedAccountPaid() {
        assertThat(ana.put(space("/shared-account"), Map.of("enabled", true))).hasStatusOk();
        var expense = expense(Map.of("amount", "800", "paidFromSharedAccount", true), ana, bruno);
        expense.remove("payerId");
        assertThat(ana.post(space("/entries"), expense)).hasStatus(201);

        assertThat(amounts(shares(bruno))).containsExactly("400.00");
        assertThat(spent(bruno, "2026-12")).isEqualTo(Map.of("EUR", "400.00"));
    }

    @Test
    void entriesSharesAndTransfersShareOneOrderWithoutGapsOrRepeats() {
        var expected = new ArrayList<String>();
        for (var day : List.of("2026-12-18", DAY)) {
            for (int i = 0; i < 3; i++) {
                expected.add(personal(ana, "1", day).get("id").asString());
                expected.add(share(Map.of("date", day), ana, bruno).get("id").asString());
                share(Map.of("date", day), bruno);
                expected.add(transfer(ana, bruno, day).get("id").asString());
            }
        }

        for (int size : List.of(1, 2, 5, 18, 50)) {
            var found = new ArrayList<String>();
            String cursor = "";
            while (cursor != null) {
                var page = json(ana.get(ana.space("/entries?period=2026-12&size=" + size + cursor)));
                var ids = idsOf(page);
                assertThat(ids).hasSizeLessThanOrEqualTo(size);
                found.addAll(ids);
                cursor = page.get("nextCursor").isNull()
                        ? null
                        : "&cursor=" + page.get("nextCursor").asString();
            }
            assertThat(found).as("pages of " + size).containsExactlyElementsOf(expected.reversed());
        }
    }

    @Test
    void theListAndTheSummaryOnlyHaveSharesOfTheirPeriod() {
        share(Map.of("amount", "10", "date", "2026-11-30"), ana, bruno);
        share(Map.of("amount", "20", "date", "2026-12-01"), ana, bruno);
        share(Map.of("amount", "40", "date", "2025-12-31"), ana, bruno);

        assertThat(amounts(json(ana.get(ana.space("/entries?period=2026-12")))
                        .get("shares")
                        .valueStream()
                        .toList()))
                .containsExactly("10.00");
        assertThat(spent(ana, "2026-12")).isEqualTo(Map.of("EUR", "10.00"));
        assertThat(spent(ana, "2026")).isEqualTo(Map.of("EUR", "15.00"));
        assertThat(spent(ana, "2025")).isEqualTo(Map.of("EUR", "20.00"));
    }

    @Test
    void onlyTheShareCountsAsSpentWhoeverPaid() {
        personal(ana, "3", DAY);
        personal(bruno, "100", DAY);
        share(Map.of("amount", "50", "payerId", ana.id()), ana, bruno);
        share(Map.of("amount", "10", "payerId", bruno.id()), ana, bruno);
        share(Map.of("amount", "7", "payerId", ana.id()), bruno);
        share(Map.of("amount", "9", "currency", "GBP"), ana, bruno);

        assertThat(spent(ana, "2026-12")).isEqualTo(Map.of("EUR", "33.00", "GBP", "4.50"));
        assertThat(spent(bruno, "2026-12")).isEqualTo(Map.of("EUR", "137.00", "GBP", "4.50"));
    }

    @Test
    void builtInCategoriesAreJoinedWithTheUsersOwn() {
        var mine = ana.category("EXPENSE", "GROCERIES");
        personal(ana, "3", DAY);
        share(Map.of("amount", "10"), ana, bruno);

        assertThat(categoryTotals(ana)).containsExactly(mine + " EUR 8.00 null");
        assertThat(shares(ana).getFirst().get("categoryId").asString()).isEqualTo(mine);
        assertThat(shares(ana).getFirst().get("householdCategory").isNull()).isTrue();
        var found = json(ana.get(ana.space("/entries?categoryId=" + mine)));
        assertThat(found.get("entries")).hasSize(1);
        assertThat(found.get("shares")).hasSize(1);
        assertThat(sharesIn(ana, ana.category("EXPENSE", "BILLS"))).isEmpty();
    }

    @Test
    void aBuiltInCategoryIsJoinedAlsoWhenItWasRenamedOrTheUserArchivedTheirOwn() {
        var mine = ana.category("EXPENSE", "GROCERIES");
        assertThat(bruno.put(
                        space("/categories/" + groceries), Map.of("name", "Food", "icon", "PIZZA", "colour", "RED")))
                .hasStatusOk();
        assertThat(ana.delete(ana.space("/categories/" + mine))).hasStatus(204);

        share(Map.of("amount", "10"), ana, bruno);

        assertThat(categoryTotals(ana)).containsExactly(mine + " EUR 5.00 null");
        assertThat(sharesIn(ana, mine)).hasSize(1);
        assertThat(json(ana.get(ana.space("/entries"))).toString()).doesNotContain("Food");
    }

    @Test
    void joiningWorksBeforeTheUsersOwnCategoriesExist() {
        share(Map.of("amount", "10"), ana, bruno);

        var total = categoryTotals(bruno);

        var mine = bruno.category("EXPENSE", "GROCERIES");
        assertThat(total).containsExactly(mine + " EUR 5.00 null");
        assertThat(shares(bruno).getFirst().get("categoryId").asString()).isEqualTo(mine);
    }

    @Test
    void theOtherCategoryForIncomesHasNoShares() {
        share(Map.of("categoryId", householdCategory("OTHER")), ana, bruno);

        assertThat(sharesIn(ana, ana.category("EXPENSE", "OTHER"))).hasSize(1);
        assertThat(sharesIn(ana, ana.category("INCOME", "OTHER"))).isEmpty();
    }

    @Test
    void aCategoryTheHouseholdCreatedStaysSeparateAndCanBeUsedAsAFilter() {
        var pets = json(ana.post(
                        space("/categories"),
                        Map.of(
                                "saveId",
                                UUID.randomUUID(),
                                "kind",
                                "EXPENSE",
                                "name",
                                "Pets",
                                "icon",
                                "PAW",
                                "colour",
                                "RED")))
                .get("id")
                .asString();
        share(Map.of("amount", "10"), ana, bruno);
        share(Map.of("amount", "30", "categoryId", pets), ana, bruno);
        share(Map.of("amount", "2", "categoryId", pets, "currency", "GBP"), ana, bruno);

        assertThat(categoryTotals(bruno))
                .containsExactly(
                        pets + " EUR 15.00 Pets",
                        bruno.category("EXPENSE", "GROCERIES") + " EUR 5.00 null",
                        pets + " GBP 1.00 Pets");
        var found = sharesIn(bruno, pets);
        assertThat(found).hasSize(2);
        var category = found.getFirst().get("householdCategory");
        assertThat(category.get("name").asString()).isEqualTo("Pets");
        assertThat(category.get("icon").asString()).isEqualTo("PAW");
        assertThat(category.get("colour").asString()).isEqualTo("RED");
        assertThat(json(bruno.get(bruno.space("/categories"))).toString()).doesNotContain("Pets");
        assertProblem(
                bruno.post(bruno.space("/entries"), personalExpense("1", DAY, pets)),
                404,
                "finance.category.not_found");
    }

    @Test
    void membersStillCannotSeeEachOthersPersonalEntries() {
        var secret = personalExpense("987.65", DAY, ana.category("EXPENSE", "GROCERIES"));
        secret.put("counterparty", "Secret Shop");
        var entry = json(ana.post(ana.space("/entries"), secret));
        share(Map.of(), ana, bruno);

        for (var uri : List.of(
                bruno.space("/entries"),
                bruno.space("/summary?period=2026-12"),
                space("/entries"),
                space("/summary?period=2026-12"))) {
            assertThat(json(bruno.get(uri)).toString())
                    .doesNotContain("Secret Shop")
                    .doesNotContain("987.65");
        }
        var id = entry.get("id").asString();
        assertProblem(bruno.get(space("/entries/" + id)), 404, "finance.entry.not_found");
        assertProblem(bruno.get(ana.space("/entries/" + id)), 404, "identity.space.not_found");
        assertProblem(bruno.get(ana.space("/entries")), 404, "identity.space.not_found");
    }

    /** Leaving is not possible yet. */
    private void removeBruno() {
        for (var table : List.of("household_member", "membership")) {
            jdbc.sql("delete from " + table + " where user_id = :user and space_id = :space")
                    .param("user", UUID.fromString(bruno.id()))
                    .param("space", UUID.fromString(household))
                    .update();
        }
    }

    private TestApi.Person join(String name) {
        var person = api.signUp(name);
        var secret =
                json(ana.post(space("/invitations"), Map.of())).get("secret").asString();
        assertThat(person.post("/api/invitations/join", Map.of("secret", secret, "displayName", name)))
                .hasStatusOk();
        return person;
    }

    private JsonNode personal(TestApi.Person person, String amount, String date) {
        return json(person.post(
                person.space("/entries"), personalExpense(amount, date, person.category("EXPENSE", "GROCERIES"))));
    }

    private static Map<String, Object> personalExpense(String amount, String date, String categoryId) {
        return new HashMap<>(Map.of(
                "saveId",
                UUID.randomUUID(),
                "kind",
                "EXPENSE",
                "amount",
                amount,
                "currency",
                "EUR",
                "date",
                date,
                "categoryId",
                categoryId));
    }

    private JsonNode share(Map<String, Object> changes, TestApi.Person... between) {
        return json(ana.post(space("/entries"), expense(changes, between)));
    }

    private Map<String, Object> expense(Map<String, Object> changes, TestApi.Person... between) {
        var expense = personalExpense("12.50", DAY, groceries);
        expense.put("payerId", ana.id());
        expense.put(
                "split",
                Map.of(
                        "method",
                        "EQUAL",
                        "memberIds",
                        Arrays.stream(between).map(TestApi.Person::id).toList()));
        expense.putAll(changes);
        return expense;
    }

    private JsonNode transfer(TestApi.Person from, TestApi.Person to, String date) {
        return json(ana.post(
                space("/transfers"),
                Map.of(
                        "saveId",
                        UUID.randomUUID(),
                        "fromId",
                        from.id(),
                        "toId",
                        to.id(),
                        "amount",
                        "20",
                        "currency",
                        "EUR",
                        "date",
                        date)));
    }

    private JsonNode withSharedAccount(String side, TestApi.Person person, String accountSide) {
        var response = ana.post(
                space("/transfers"),
                Map.of(
                        "saveId",
                        UUID.randomUUID(),
                        side,
                        person.id(),
                        accountSide,
                        true,
                        "amount",
                        "20",
                        "currency",
                        "EUR",
                        "date",
                        DAY));
        assertThat(response).hasStatus(201);
        return json(response);
    }

    private static List<JsonNode> shares(TestApi.Person person) {
        return json(person.get(person.space("/entries")))
                .get("shares")
                .valueStream()
                .toList();
    }

    private static List<JsonNode> sharesIn(TestApi.Person person, String categoryId) {
        return json(person.get(person.space("/entries?categoryId=" + categoryId)))
                .get("shares")
                .valueStream()
                .toList();
    }

    private static List<JsonNode> transfers(TestApi.Person person) {
        return json(person.get(person.space("/entries")))
                .get("transfers")
                .valueStream()
                .toList();
    }

    private static List<String> amounts(List<JsonNode> shares) {
        return shares.stream().map(share -> share.get("amount").asString()).toList();
    }

    /** In the order of the list, which a client restores from the dates and IDs. */
    private static List<String> idsOf(JsonNode page) {
        record Place(String date, String id) {}
        return Stream.of("entries", "shares", "transfers")
                .flatMap(kind -> page.get(kind)
                        .valueStream()
                        .map(row -> new Place(
                                row.get("date").asString(),
                                row.get(kind.equals("shares") ? "entryId" : "id")
                                        .asString())))
                .sorted((a, b) -> (b.date() + b.id()).compareTo(a.date() + a.id()))
                .map(Place::id)
                .toList();
    }

    private static Map<String, String> spent(TestApi.Person person, String period) {
        var spent = new HashMap<String, String>();
        for (var total :
                json(person.get(person.space("/summary?period=" + period))).get("totals")) {
            spent.put(total.get("currency").asString(), total.get("spent").asString());
        }
        return spent;
    }

    private static List<String> categoryTotals(TestApi.Person person) {
        return json(person.get(person.space("/summary?period=2026-12")))
                .get("categories")
                .valueStream()
                .map(total -> String.join(
                        " ",
                        total.get("categoryId").asString(),
                        total.get("currency").asString(),
                        total.get("amount").asString(),
                        total.get("householdCategory").isNull()
                                ? "null"
                                : total.get("householdCategory").get("name").asString()))
                .toList();
    }

    private String householdCategory(String starterKey) {
        return json(ana.get(space("/categories")))
                .valueStream()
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
