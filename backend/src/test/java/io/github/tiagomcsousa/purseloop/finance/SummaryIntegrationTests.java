package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.assertj.core.groups.Tuple;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class SummaryIntegrationTests {

    @Autowired
    TestApi api;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String groceries;
    private String health;
    private String salary;

    @BeforeEach
    void signUp() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        groceries = ana.category("EXPENSE", "GROCERIES");
        health = ana.category("EXPENSE", "HEALTH");
        salary = ana.category("INCOME", "SALARY");
    }

    @Test
    void totalsAreExactForEachCurrency() {
        spend("0.10", "EUR", "2026-12-01", groceries);
        spend("0.20", "EUR", "2026-12-31", groceries);
        spend("24.00", "GBP", "2026-12-10", health);
        earn("1500.00", "EUR", "2026-12-15");

        var summary = summary(ana);

        assertThat(summary.get("totals").valueStream().map(SummaryIntegrationTests::totals))
                .containsExactly(tuple("EUR", "0.30", "1500.00"), tuple("GBP", "24.00", "0.00"));
    }

    @Test
    void expensesAndThenIncomesAreSplitByCategoryLargestFirst() {
        spend("10.00", "EUR", "2026-12-01", groceries);
        spend("5.50", "EUR", "2026-12-02", groceries);
        spend("40.00", "EUR", "2026-12-03", health);
        spend("3.00", "GBP", "2026-12-03", groceries);
        var gifts = ana.category("INCOME", "GIFTS");
        add("INCOME", "60.00", "EUR", "2026-12-14", gifts);
        earn("1500.00", "EUR", "2026-12-15");

        assertThat(categories(summary(ana)))
                .containsExactly(
                        tuple("EXPENSE", health, "EUR", "40.00"),
                        tuple("EXPENSE", groceries, "EUR", "15.50"),
                        tuple("EXPENSE", groceries, "GBP", "3.00"),
                        tuple("INCOME", salary, "EUR", "1500.00"),
                        tuple("INCOME", gifts, "EUR", "60.00"));
    }

    @Test
    void onlyEntriesOfTheMonthCount() {
        spend("1.00", "EUR", "2026-11-30", groceries);
        spend("2.00", "EUR", "2026-12-01", groceries);
        spend("4.00", "EUR", "2026-12-31", groceries);
        spend("8.00", "EUR", "2027-01-01", groceries);

        assertThat(categories(summary(ana))).containsExactly(tuple("EXPENSE", groceries, "EUR", "6.00"));
    }

    @Test
    void aYearCountsEveryEntryFromItsFirstToItsLastDay() {
        spend("1.00", "EUR", "2025-12-31", groceries);
        spend("2.00", "EUR", "2026-01-01", groceries);
        spend("4.00", "EUR", "2026-12-31", groceries);
        spend("8.00", "EUR", "2027-01-01", groceries);

        assertThat(categories(summary(ana, "2026"))).containsExactly(tuple("EXPENSE", groceries, "EUR", "6.00"));
    }

    @Test
    void aTotalCanBeLargerThanTheLargestEntry() {
        spend("999999999999.99", "EUR", "2026-12-01", groceries);
        spend("999999999999.99", "EUR", "2026-12-01", groceries);

        assertThat(categories(summary(ana))).containsExactly(tuple("EXPENSE", groceries, "EUR", "1999999999999.98"));
    }

    @Test
    void aMonthWithoutEntriesIsEmpty() {
        var summary = summary(ana);

        assertThat(summary.get("totals")).isEmpty();
        assertThat(summary.get("categories")).isEmpty();
    }

    @Test
    void anotherUsersSummaryCannotBeRead() {
        spend("10.00", "EUR", "2026-12-01", groceries);

        assertThat(summary(bruno).get("totals")).isEmpty();
        assertProblem(bruno.get(ana.space("/summary?period=2026-12")), 404, "identity.space.not_found");
    }

    private void spend(String amount, String currency, String date, String categoryId) {
        add("EXPENSE", amount, currency, date, categoryId);
    }

    private void earn(String amount, String currency, String date) {
        add("INCOME", amount, currency, date, salary);
    }

    private void add(String kind, String amount, String currency, String date, String categoryId) {
        var entry = Map.of(
                "kind",
                kind,
                "amount",
                amount,
                "currency",
                currency,
                "date",
                date,
                "categoryId",
                categoryId,
                "saveId",
                UUID.randomUUID());
        assertThat(ana.post(ana.space("/entries"), entry)).hasStatus(201);
    }

    private static JsonNode summary(TestApi.Person person) {
        return summary(person, "2026-12");
    }

    private static JsonNode summary(TestApi.Person person, String period) {
        return json(person.get(person.space("/summary?period=" + period)));
    }

    private static Tuple totals(JsonNode total) {
        return tuple(
                total.get("currency").asString(),
                total.get("spent").asString(),
                total.get("earned").asString());
    }

    private static List<Tuple> categories(JsonNode summary) {
        return summary.get("categories")
                .valueStream()
                .map(category -> tuple(
                        category.get("kind").asString(),
                        category.get("categoryId").asString(),
                        category.get("currency").asString(),
                        category.get("amount").asString()))
                .toList();
    }
}
