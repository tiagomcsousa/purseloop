package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
@ExtendWith(OutputCaptureExtension.class)
class EntryIntegrationTests {

    @Autowired
    TestApi api;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String groceries;

    @BeforeEach
    void signUp() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        groceries = category(ana, "EXPENSE", "GROCERIES");
    }

    @Test
    void anAddedExpenseAppearsInItsMonth() {
        var response = add(Map.of("counterparty", "  Mercado Azul ", "description", "Weekly shopping"));

        assertThat(response).hasStatus(201);
        var added = json(response);
        assertThat(UUID.fromString(added.get("id").asString()).version()).isEqualTo(7);
        assertThat(added.get("kind").asString()).isEqualTo("EXPENSE");
        assertThat(added.get("amount").isString()).isTrue();
        assertThat(added.get("amount").asString()).isEqualTo("12.50");
        assertThat(added.get("currency").asString()).isEqualTo("EUR");
        assertThat(added.get("date").asString()).isEqualTo("2026-12-19");
        assertThat(added.get("categoryId").asString()).isEqualTo(groceries);
        assertThat(added.get("counterparty").asString()).isEqualTo("Mercado Azul");
        assertThat(added.get("description").asString()).isEqualTo("Weekly shopping");
        assertThat(entries(ana, "2026-12")).containsExactly(added);
    }

    @Test
    void anIncomeUsesAnIncomeCategory() {
        var salary = category(ana, "INCOME", "SALARY");

        var added = json(add(Map.of("kind", "INCOME", "categoryId", salary)));

        assertThat(added.get("kind").asString()).isEqualTo("INCOME");
        assertProblem(add(Map.of("kind", "INCOME")), 400, "finance.entry.category_kind_mismatch");
    }

    @Test
    void blankOptionalTextIsStoredAsMissing() {
        var added = json(add(Map.of("counterparty", "   ", "description", "")));

        assertThat(added.get("counterparty").isNull()).isTrue();
        assertThat(added.get("description").isNull()).isTrue();
    }

    @ParameterizedTest
    @CsvSource({
        "amount, 0, finance.entry.amount_not_positive",
        "amount, -5, finance.entry.amount_not_positive",
        "amount, 1.234, money.amount.too_many_decimals",
        "amount, 1000000000000, money.amount.too_large",
        "amount, 1e2147483647, money.amount.too_large",
        "amount, , money.amount.missing",
        "currency, , money.currency.unknown",
        "currency, ABC, money.currency.unknown",
        "currency, XXX, money.currency.unknown",
        "kind, , finance.entry.kind_missing",
        "date, , finance.entry.date_missing",
        "date, 1899-12-31, finance.entry.date_out_of_range",
        "date, +10000-01-01, finance.entry.date_out_of_range",
        "categoryId, , finance.entry.category_missing"
    })
    void brokenRulesHaveAStableCode(String field, String value, String code) {
        var change = new HashMap<String, Object>();
        change.put(field, value);

        assertProblem(add(change), 400, code);
        assertThat(entries(ana, "2026-12")).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"counterparty, 100", "description, 200"})
    void textHasAMaximumLength(String field, int limit) {
        assertThat(add(Map.of(field, "x".repeat(limit)))).hasStatus(201);
        assertProblem(add(Map.of(field, "x".repeat(limit + 1))), 400, "finance.entry." + field + "_too_long");
    }

    @Test
    void theCurrencyDecidesHowManyDecimalsAreAllowed() {
        assertThat(json(add(Map.of("currency", "JPY", "amount", "500")))
                        .get("amount")
                        .asString())
                .isEqualTo("500");
        assertProblem(add(Map.of("currency", "JPY", "amount", "500.5")), 400, "money.amount.too_many_decimals");
    }

    @Test
    void anEntryBelongsToTheMonthOfItsDateEvenInTheFuture() {
        addOn("2026-11-30");
        addOn("2026-12-01");
        addOn("2026-12-31");
        addOn("2027-01-01");

        assertThat(dates(entries(ana, "2026-12"))).containsExactly("2026-12-31", "2026-12-01");
        assertThat(dates(entries(ana, "2027-01"))).containsExactly("2027-01-01");
    }

    @Test
    void theNewestEntriesComeFirst() {
        var first = addOn("2026-12-10");
        var second = addOn("2026-12-10");
        var laterDate = addOn("2026-12-11");

        assertThat(entries(ana, "2026-12")).containsExactly(laterDate, second, first);
    }

    @Test
    void anEntryAddedBetweenTwoPagesCausesNoGapsOrDuplicates() {
        var added = new ArrayList<>(IntStream.range(0, 60)
                .mapToObj(i -> addOn("2026-12-%02d".formatted(1 + i / 3)))
                .toList());

        var firstPage = page(ana, "period=2026-12");
        addOn("2026-12-31");
        var secondPage =
                page(ana, "period=2026-12&cursor=" + firstPage.get("nextCursor").asString());

        var seen = new ArrayList<>(firstPage.get("entries").valueStream().toList());
        assertThat(seen).hasSize(50);
        seen.addAll(secondPage.get("entries").valueStream().toList());
        assertThat(seen).containsExactlyElementsOf(added.reversed());
        assertThat(secondPage.get("nextCursor").isNull()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"period=2026-13", "period=december", "period="})
    void anInvalidPeriodIsRejected(String query) {
        assertProblem(ana.get(ana.space("/entries?" + query)), 400, "finance.period.invalid");
    }

    @Test
    void anInvalidCursorIsRejected() {
        assertProblem(
                ana.get(ana.space("/entries?period=2026-12&cursor=nonsense")), 400, "finance.entry.cursor_invalid");
    }

    @Test
    void anotherUsersEntriesCannotBeListedOrAddedTo() {
        addOn("2026-12-10");

        assertThat(entries(bruno, "2026-12")).isEmpty();
        assertProblem(bruno.get(ana.space("/entries?period=2026-12")), 404, "identity.space.not_found");
        assertProblem(bruno.post(ana.space("/entries"), entry(Map.of())), 404, "identity.space.not_found");
        assertThat(entries(ana, "2026-12")).hasSize(1);
    }

    @Test
    void anotherUsersCategoryCannotBeUsed() {
        var body = entry(Map.of("categoryId", category(bruno, "EXPENSE", "GROCERIES")));

        assertProblem(ana.post(ana.space("/entries"), body), 404, "finance.category.not_found");
    }

    @Test
    void personalDataIsNeverLogged(CapturedOutput output) {
        add(Map.of("counterparty", "Secret Shop", "description", "Secret gift", "amount", "987.65"));
        add(Map.of("counterparty", "Secret Shop", "amount", "Secret 987.65"));
        add(Map.of("counterparty", "Secret Shop".repeat(20)));

        assertThat(output).doesNotContain("Secret").doesNotContain("987.65");
    }

    private JsonNode addOn(String date) {
        return json(add(Map.of("date", date)));
    }

    private MvcTestResult add(Map<String, Object> changes) {
        return ana.post(ana.space("/entries"), entry(changes));
    }

    private Map<String, Object> entry(Map<String, Object> changes) {
        var entry = new HashMap<String, Object>(Map.of(
                "kind", "EXPENSE",
                "amount", "12.5",
                "currency", "EUR",
                "date", "2026-12-19",
                "categoryId", groceries));
        entry.putAll(changes);
        return entry;
    }

    private static JsonNode page(TestApi.Person person, String query) {
        return json(person.get(person.space("/entries?" + query)));
    }

    private static List<JsonNode> entries(TestApi.Person person, String period) {
        return page(person, "period=" + period).get("entries").valueStream().toList();
    }

    private static List<String> dates(List<JsonNode> entries) {
        return entries.stream().map(entry -> entry.get("date").asString()).toList();
    }

    private static String category(TestApi.Person person, String kind, String starterKey) {
        return json(person.get(person.space("/categories")))
                .valueStream()
                .filter(category -> category.get("kind").asString().equals(kind)
                        && category.get("starterKey").asString().equals(starterKey))
                .findFirst()
                .orElseThrow()
                .get("id")
                .asString();
    }
}
