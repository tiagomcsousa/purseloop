package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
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
class SettlingIntegrationTests {

    @Autowired
    TestApi api;

    @Autowired
    JdbcClient jdbc;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private TestApi.Person carla;
    private String household;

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
    }

    @Test
    void nothingIsLeftToSettleAtFirst() {
        assertThat(toSettle(ana)).isEmpty();
    }

    @Test
    void aPositionIsWhatAMemberPaidMinusTheirShares() {
        expense("30", "EUR", ana, ana, bruno, carla);
        expense("10", "EUR", bruno, bruno, carla);

        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "20.00", bruno.id(), "-5.00", carla.id(), "-15.00"));
        assertThat(toSettle(carla)).isEqualTo(toSettle(ana));
    }

    @Test
    void aTransferRaisesThePositionOfWhoPaysAndLowersTheOther() {
        expense("50", "EUR", ana, ana, bruno);

        var response = record(bruno, bruno, ana, "20");

        assertThat(response).hasStatus(201);
        var transfer = json(response);
        assertThat(transfer.get("fromId").asString()).isEqualTo(bruno.id());
        assertThat(transfer.get("toId").asString()).isEqualTo(ana.id());
        assertThat(transfer.get("amount").asString()).isEqualTo("20.00");
        assertThat(transfer.get("currency").asString()).isEqualTo("EUR");
        assertThat(transfer.get("date").asString()).isEqualTo("2026-12-20");
        assertThat(transfer.get("addedBy").asString()).isEqualTo(bruno.id());
        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "5.00", bruno.id(), "-5.00", carla.id(), "0.00"));

        record(bruno, bruno, ana, "5");
        assertThat(toSettle(ana)).isEmpty();
    }

    @Test
    void payingMoreThanNeededTurnsThePositionsAround() {
        expense("49", "EUR", ana, ana, bruno);

        record(bruno, bruno, ana, "25");

        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "-0.50", bruno.id(), "0.50", carla.id(), "0.00"));
        assertThat(suggestions("EUR")).containsExactly(suggestion(ana, bruno, "0.50"));
    }

    @Test
    void positionsCoverAllTimeAndKeepCurrenciesApart() {
        expense("20", "EUR", ana, "2019-01-01", ana, bruno);
        expense("1001", "JPY", bruno, ana, bruno);

        assertThat(currencies()).containsExactly("EUR", "JPY");
        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "10.00", bruno.id(), "-10.00", carla.id(), "0.00"));
        assertThat(positions("JPY")).isEqualTo(Map.of(ana.id(), "-500", bruno.id(), "500", carla.id(), "0"));

        record(bruno, bruno, ana, "10");
        assertThat(currencies()).containsExactly("JPY");
    }

    @Test
    void theLargestDebtIsSuggestedFirstAndGoesToWhoIsFurthestAhead() {
        var diogo = api.signUp("diogo");
        join(diogo, "Diogo");
        expense("30", "EUR", ana, bruno);
        expense("50", "EUR", ana, diogo);
        expense("20", "EUR", carla, diogo);

        assertThat(suggestions("EUR"))
                .containsExactly(
                        suggestion(diogo, ana, "70.00"),
                        suggestion(bruno, carla, "20.00"),
                        suggestion(bruno, ana, "10.00"));
    }

    @Test
    void recordingTheSuggestedTransfersSettlesEverything() {
        expense("100", "EUR", ana, ana, bruno, carla);
        expense("33.34", "EUR", bruno, ana, bruno, carla);
        expense("0.05", "EUR", carla, ana, bruno);
        expense("10", "KWD", carla, ana, bruno, carla);

        for (var each : toSettle(ana)) {
            var suggested = each.get("suggestedTransfers");
            assertThat(suggested.size()).isBetween(1, 2);
            for (var one : suggested) {
                assertThat(ana.post(
                                space("/transfers"),
                                Map.of(
                                        "saveId", UUID.randomUUID(),
                                        "fromId", one.get("fromId").asString(),
                                        "toId", one.get("toId").asString(),
                                        "amount", one.get("amount").asString(),
                                        "currency", each.get("currency").asString(),
                                        "date", "2026-12-20")))
                        .hasStatus(201);
            }
        }

        assertThat(toSettle(ana)).isEmpty();
    }

    @Test
    void anyMemberCanRecordChangeAndDeleteATransferOfOthers() {
        var added = json(record(carla, bruno, ana, "20"));

        var changed = json(ana.put(uri(added), transfer(carla, bruno, "7.50")));

        assertThat(changed.get("id")).isEqualTo(added.get("id"));
        assertThat(changed.get("addedBy").asString()).isEqualTo(carla.id());
        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "0.00", bruno.id(), "-7.50", carla.id(), "7.50"));

        assertThat(bruno.delete(uri(added))).hasStatus(204);
        assertThat(toSettle(ana)).isEmpty();
        assertProblem(bruno.delete(uri(added)), 404, "finance.transfer.not_found");
        assertProblem(bruno.put(uri(added), transfer(carla, bruno, "1")), 404, "finance.transfer.not_found");
    }

    @Test
    void savingAgainStoresTheTransferOnce() throws Exception {
        var body = transfer(bruno, ana, "20");
        var start = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var results = Stream.of(1, 2)
                    .map(each -> executor.submit(() -> {
                        start.await();
                        return bruno.post(space("/transfers"), body);
                    }))
                    .toList();
            assertThat(json(results.get(0).get())).isEqualTo(json(results.get(1).get()));
        }
        body.put("amount", "15");

        assertThat(bruno.post(space("/transfers"), body)).hasStatus(201);

        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "-15.00", bruno.id(), "15.00", carla.id(), "0.00"));
    }

    @Test
    void changingATransferWhileItIsDeletedNeverFails() throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 40; i++) {
                var added = json(record(ana, bruno, ana, "10"));
                var change = transfer(bruno, ana, "20");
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
        assertThat(toSettle(ana)).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({
        "fromId, , finance.transfer.person_missing",
        "toId, , finance.transfer.person_missing",
        "amount, 0, finance.transfer.amount_not_positive",
        "amount, -5, finance.transfer.amount_not_positive",
        "amount, 1.001, money.amount.too_many_decimals",
        "amount, , money.amount.missing",
        "currency, XXX, money.currency.unknown",
        "date, , finance.transfer.date_missing",
        "date, 1899-12-31, finance.transfer.date_out_of_range",
        "date, 3000-01-01, finance.transfer.date_out_of_range",
        "saveId, 1-1-1-1-1, finance.save_id.invalid"
    })
    void aTransferNeedsValidDetails(String field, String value, String code) {
        var body = transfer(bruno, ana, "20");
        body.put(field, value);

        assertProblem(ana.post(space("/transfers"), body), 400, code);
        assertThat(toSettle(ana)).isEmpty();
    }

    @Test
    void aTransferIsBetweenTwoDifferentMembers() {
        var stranger = api.signUp("stranger");

        assertProblem(record(ana, ana, ana, "1"), 400, "finance.transfer.same_person");
        assertProblem(record(ana, ana, stranger, "1"), 400, "finance.transfer.not_member");
        assertProblem(record(ana, stranger, ana, "1"), 400, "finance.transfer.not_member");
    }

    @Test
    void aPersonalSpaceHasNothingToSettle() {
        assertProblem(ana.get(ana.space("/positions")), 404, "finance.transfer.not_in_household");
        assertProblem(
                ana.post(ana.space("/transfers"), transfer(ana, bruno, "1")), 404, "finance.transfer.not_in_household");
    }

    @Test
    void transfersShareThePagesOfTheListWithExpenses() {
        var oldest = json(record(ana, bruno, ana, "1"));
        var expense = expense("10", "EUR", ana, ana, bruno);
        var newest = json(record(ana, carla, ana, "2"));
        var dayBefore = expense("10", "EUR", ana, "2026-12-19", ana, bruno);

        var first = json(bruno.get(space("/entries?size=2")));
        assertThat(first.get("transfers")).containsExactly(newest);
        assertThat(first.get("entries")).containsExactly(expense);

        var second = json(bruno.get(
                space("/entries?size=2&cursor=" + first.get("nextCursor").asString())));
        assertThat(second.get("transfers")).containsExactly(oldest);
        assertThat(second.get("entries")).containsExactly(dayBefore);
        assertThat(second.get("nextCursor").isNull()).isTrue();
    }

    @Test
    void theListOnlyHasTransfersOfItsPeriodAndNoneOfACategory() {
        var added = json(record(ana, bruno, ana, "1"));

        assertThat(json(ana.get(space("/entries?period=2026-12"))).get("transfers"))
                .containsExactly(added);
        assertThat(json(ana.get(space("/entries?period=2026-11"))).get("transfers"))
                .isEmpty();
        assertThat(json(ana.get(space("/entries?categoryId=" + groceries()))).get("transfers"))
                .isEmpty();
        assertThat(json(ana.get(ana.space("/entries"))).get("transfers")).isEmpty();
    }

    @Test
    void transfersNeverCountInASummary() {
        record(ana, bruno, ana, "20");

        assertThat(json(ana.get(space("/summary?period=2026-12"))).get("totals"))
                .isEmpty();
    }

    @Test
    void othersHaveNoAccess() {
        var added = json(record(ana, bruno, ana, "20"));
        removeCarla();

        for (var person : List.of(api.signUp("stranger"), carla)) {
            var body = transfer(bruno, ana, "1");
            assertProblem(person.get(space("/positions")), 404, "identity.space.not_found");
            assertProblem(person.post(space("/transfers"), body), 404, "identity.space.not_found");
            assertProblem(person.put(uri(added), body), 404, "identity.space.not_found");
            assertProblem(person.delete(uri(added)), 404, "identity.space.not_found");
            var elsewhere = person.space("/transfers/" + added.get("id").asString());
            assertProblem(person.delete(elsewhere), 404, "finance.transfer.not_found");
        }
        assertThat(positions("EUR")).isEqualTo(Map.of(ana.id(), "-20.00", bruno.id(), "20.00"));
    }

    @Test
    void amountsAreNeverLogged(CapturedOutput output) {
        record(ana, bruno, ana, "987.65");
        record(ana, ana, ana, "987.65");

        assertThat(output).doesNotContain("987.65");
    }

    /** Leaving is not possible yet. */
    private void removeCarla() {
        for (var table : List.of("household_member", "membership")) {
            jdbc.sql("delete from " + table + " where user_id = :user and space_id = :space")
                    .param("user", UUID.fromString(carla.id()))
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

    private JsonNode expense(String amount, String currency, TestApi.Person payer, TestApi.Person... split) {
        return expense(amount, currency, payer, "2026-12-20", split);
    }

    private JsonNode expense(
            String amount, String currency, TestApi.Person payer, String date, TestApi.Person... split) {
        return json(ana.post(
                space("/entries"),
                Map.of(
                        "saveId",
                        UUID.randomUUID(),
                        "kind",
                        "EXPENSE",
                        "amount",
                        amount,
                        "currency",
                        currency,
                        "date",
                        date,
                        "categoryId",
                        groceries(),
                        "payerId",
                        payer.id(),
                        "split",
                        Map.of(
                                "method",
                                "EQUAL",
                                "memberIds",
                                Stream.of(split).map(TestApi.Person::id).toList()))));
    }

    private String groceries() {
        return json(ana.get(space("/categories")))
                .valueStream()
                .filter(category -> category.get("starterKey").asString().equals("GROCERIES"))
                .findFirst()
                .orElseThrow()
                .get("id")
                .asString();
    }

    private MvcTestResult record(TestApi.Person by, TestApi.Person from, TestApi.Person to, String amount) {
        return by.post(space("/transfers"), transfer(from, to, amount));
    }

    private static Map<String, Object> transfer(TestApi.Person from, TestApi.Person to, String amount) {
        return new HashMap<>(Map.of(
                "saveId",
                UUID.randomUUID(),
                "fromId",
                from.id(),
                "toId",
                to.id(),
                "amount",
                amount,
                "currency",
                "EUR",
                "date",
                "2026-12-20"));
    }

    private List<JsonNode> toSettle(TestApi.Person member) {
        return json(member.get(space("/positions"))).valueStream().toList();
    }

    private List<String> currencies() {
        return toSettle(ana).stream()
                .map(each -> each.get("currency").asString())
                .toList();
    }

    private JsonNode toSettleIn(String currency) {
        return toSettle(ana).stream()
                .filter(each -> each.get("currency").asString().equals(currency))
                .findFirst()
                .orElseThrow();
    }

    private Map<String, String> positions(String currency) {
        var positions = new HashMap<String, String>();
        for (var each : toSettleIn(currency).get("positions")) {
            positions.put(each.get("memberId").asString(), each.get("amount").asString());
        }
        return positions;
    }

    private List<List<String>> suggestions(String currency) {
        return toSettleIn(currency)
                .get("suggestedTransfers")
                .valueStream()
                .map(each -> List.of(
                        each.get("fromId").asString(),
                        each.get("toId").asString(),
                        each.get("amount").asString()))
                .toList();
    }

    private static List<String> suggestion(TestApi.Person from, TestApi.Person to, String amount) {
        return List.of(from.id(), to.id(), amount);
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }

    private String uri(JsonNode transfer) {
        return space("/transfers/" + transfer.get("id").asString());
    }
}
