package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class SharedAccountIntegrationTests {

    private static final TestApi.Person ACCOUNT = null;

    @Autowired
    TestApi api;

    @Autowired
    JdbcClient jdbc;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String household;

    @BeforeEach
    void anaOwnsAHouseholdWithBruno() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        household = json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                .get("id")
                .asString();
        join(bruno, "Bruno");
    }

    @Test
    void aHouseholdStartsWithoutASharedAccount() {
        assertThat(isOnFor(ana)).isFalse();
        assertThat(isOnFor(bruno)).isFalse();
    }

    @Test
    void theOwnerTurnsItOnAndOffForEveryone() {
        assertThat(json(turn(ana, true)).get("enabled").asBoolean()).isTrue();
        assertThat(isOnFor(bruno)).isTrue();

        assertThat(json(turn(ana, false)).get("enabled").asBoolean()).isFalse();
        assertThat(isOnFor(bruno)).isFalse();

        assertThat(turn(ana, true)).hasStatusOk();
        assertThat(isOnFor(bruno)).isTrue();
    }

    @Test
    void settingTheSameAgainChangesNothing() {
        assertThat(turn(ana, false)).hasStatusOk();
        assertThat(isOnFor(ana)).isFalse();

        turn(ana, true);
        assertThat(turn(ana, true)).hasStatusOk();
        assertThat(isOnFor(ana)).isTrue();
    }

    @Test
    void turningItOnForTheFirstTimeTwiceAtOnceNeverFails() throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 20; i++) {
                var owner = api.signUp("owner");
                household = json(owner.post("/api/households", Map.of("name", "Home", "displayName", "Owner")))
                        .get("id")
                        .asString();
                var start = new CyclicBarrier(2);
                var results = Stream.of(1, 2)
                        .map(each -> executor.submit(() -> {
                            start.await();
                            return turn(owner, true);
                        }))
                        .toList();

                for (var result : results) assertThat(result.get()).hasStatusOk();
                assertThat(isOnFor(owner)).isTrue();
            }
        }
    }

    @Test
    void onlyTheOwnerChangesIt() {
        assertProblem(turn(bruno, true), 403, "identity.space.owner_only");
        assertThat(isOnFor(ana)).isFalse();

        turn(ana, true);
        assertProblem(turn(bruno, false), 403, "identity.space.owner_only");
        assertThat(isOnFor(ana)).isTrue();
    }

    @Test
    void theSettingNeedsAValue() {
        assertProblem(ana.put(space("/shared-account"), Map.of()), 400, "finance.shared_account.enabled_missing");
    }

    @Test
    void aPersonalSpaceHasNoSharedAccount() {
        assertProblem(ana.get(ana.space("/shared-account")), 404, "finance.shared_account.not_in_household");
        assertProblem(
                ana.put(ana.space("/shared-account"), Map.of("enabled", true)),
                404,
                "finance.shared_account.not_in_household");
    }

    @Test
    void othersHaveNoAccess() {
        turn(ana, true);
        remove(bruno);

        for (var person : List.of(api.signUp("stranger"), bruno)) {
            assertProblem(person.get(space("/shared-account")), 404, "identity.space.not_found");
            assertProblem(turn(person, false), 404, "identity.space.not_found");
        }
        assertThat(isOnFor(ana)).isTrue();
    }

    @Test
    void theRentExampleGivesOneFigureForTheAccountAndTheOthers() {
        turn(ana, true);

        var rent = json(add(ana, expense(ACCOUNT, "800", ana, bruno)));
        assertThat(rent.get("paidFromSharedAccount").asBoolean()).isTrue();
        assertThat(rent.get("payerId").isNull()).isTrue();
        assertThat(rent.get("addedBy").asString()).isEqualTo(ana.id());
        assertThat(rent.get("split").get("shares")).hasSize(2);
        assertThat(positions("EUR")).containsExactly("-400.00", "-400.00");

        var added = json(record(ana, transfer(ana, ACCOUNT, "400")));
        assertThat(added.get("fromId").asString()).isEqualTo(ana.id());
        assertThat(added.get("fromSharedAccount").asBoolean()).isFalse();
        assertThat(added.get("toId").isNull()).isTrue();
        assertThat(added.get("toSharedAccount").asBoolean()).isTrue();
        assertThat(positions("EUR")).containsExactly("0.00", "-400.00");

        record(bruno, transfer(bruno, ACCOUNT, "300"));
        assertThat(positions("EUR")).containsExactly("0.00", "-100.00");

        var groceries = json(add(bruno, expense(bruno, "100", ana, bruno)));
        assertThat(groceries.get("paidFromSharedAccount").asBoolean()).isFalse();
        assertThat(positions("EUR")).containsExactly("-50.00", "-50.00");
        assertThat(suggestions("EUR"))
                .containsExactly(suggestion(ana, ACCOUNT, "50.00"), suggestion(bruno, ACCOUNT, "50.00"));

        var list = json(bruno.get(space("/entries")));
        assertThat(list.get("entries")).containsExactly(groceries, rent);
        assertThat(list.get("transfers")).contains(added);
        assertThat(json(ana.get(space("/summary?period=2026-12")))
                        .get("totals")
                        .get(0)
                        .get("spent")
                        .asString())
                .isEqualTo("900.00");
    }

    @Test
    void whatIsInTheAccountEqualsTheSumOfAllPositions() {
        turn(ana, true);

        record(ana, transfer(ana, ACCOUNT, "500"));
        assertThat(sumOfPositions()).isEqualByComparingTo("500");
        record(ana, transfer(ACCOUNT, bruno, "120.50"));
        assertThat(sumOfPositions()).isEqualByComparingTo("379.50");
        var bill = json(add(bruno, expense(ACCOUNT, "400.01", ana, bruno)));
        assertThat(sumOfPositions()).isEqualByComparingTo("-20.51");
        add(ana, expense(ana, "33.33", ana, bruno));
        record(bruno, transfer(bruno, ana, "10"));
        assertThat(sumOfPositions()).isEqualByComparingTo("-20.51");

        assertThat(ana.put(space("/entries/" + bill.get("id").asString()), expense(ACCOUNT, "100", bruno)))
                .hasStatusOk();
        assertThat(sumOfPositions()).isEqualByComparingTo("279.50");
        assertThat(ana.delete(space("/entries/" + bill.get("id").asString()))).hasStatus(204);
        assertThat(sumOfPositions()).isEqualByComparingTo("379.50");
    }

    @Test
    void membersWhoAreAheadTakeOutWhatTheAccountHasTooMuch() {
        turn(ana, true);
        record(ana, transfer(ana, ACCOUNT, "100"));
        add(bruno, expense(ACCOUNT, "40", bruno));

        assertThat(positions("EUR")).containsExactly("100.00", "-40.00");
        assertThat(suggestions("EUR"))
                .containsExactly(suggestion(ACCOUNT, ana, "60.00"), suggestion(bruno, ana, "40.00"));
        recordAllSuggestions();
        assertThat(ana.get(space("/positions"))).bodyJson().isEqualTo("[]");
    }

    @Test
    void theAccountIsFilledBeforeMembersWhoAreAhead() {
        var carla = api.signUp("carla");
        var diogo = api.signUp("diogo");
        join(carla, "Carla");
        join(diogo, "Diogo");
        turn(ana, true);
        add(ana, expense(ACCOUNT, "50", bruno));
        add(ana, expense(ACCOUNT, "10", carla));
        add(ana, expense(ana, "30", bruno, carla));
        add(ana, expense(diogo, "15.01", bruno, carla));

        assertThat(positions("EUR")).containsExactly("30.00", "-72.51", "-32.50", "15.01");
        assertThat(suggestions("EUR"))
                .containsExactly(
                        suggestion(bruno, ACCOUNT, "60.00"),
                        suggestion(carla, ana, "30.00"),
                        suggestion(bruno, diogo, "12.51"),
                        suggestion(carla, diogo, "2.50"));
        recordAllSuggestions();
        assertThat(ana.get(space("/positions"))).bodyJson().isEqualTo("[]");
    }

    @Test
    void severalMembersFillTheAccountWhenOneIsNotEnough() {
        var carla = api.signUp("carla");
        join(carla, "Carla");
        turn(ana, true);
        add(ana, expense(ACCOUNT, "90", ana, bruno, carla));
        add(ana, expense(ana, "20", bruno, carla));

        assertThat(positions("EUR")).containsExactly("-10.00", "-40.00", "-40.00");
        assertThat(suggestions("EUR"))
                .containsExactly(
                        suggestion(bruno, ACCOUNT, "40.00"),
                        suggestion(carla, ACCOUNT, "40.00"),
                        suggestion(ana, ACCOUNT, "10.00"));
    }

    @Test
    void currenciesStaySeparate() {
        turn(ana, true);
        var yen = expense(ACCOUNT, "1001", ana, bruno);
        yen.put("currency", "JPY");
        add(ana, yen);
        record(ana, transfer(ana, ACCOUNT, "10"));

        assertThat(positions("JPY")).containsExactly("-501", "-500");
        assertThat(positions("EUR")).containsExactly("10.00", "0.00");
        assertThat(suggestions("JPY"))
                .containsExactly(suggestion(ana, ACCOUNT, "501"), suggestion(bruno, ACCOUNT, "500"));
        assertThat(suggestions("EUR")).containsExactly(suggestion(ACCOUNT, ana, "10.00"));

        record(ana, transfer(ACCOUNT, ana, "10"));
        assertProblem(turn(ana, false), 400, "finance.shared_account.not_settled");

        recordAllSuggestions();
        assertThat(turn(ana, false)).hasStatusOk();
    }

    @Test
    void leftoverCentsGoToWhoeverInTheSplitJoinedFirst() {
        turn(ana, true);
        var carla = api.signUp("carla");
        join(carla, "Carla");

        assertThat(shares(json(add(carla, expense(ACCOUNT, "10", carla, bruno, ana)))))
                .isEqualTo(Map.of(ana.id(), "3.34", bruno.id(), "3.33", carla.id(), "3.33"));
        assertThat(shares(json(add(carla, expense(ACCOUNT, "0.05", carla, bruno)))))
                .isEqualTo(Map.of(bruno.id(), "0.03", carla.id(), "0.02"));
        var byPercentages = expense(ACCOUNT, "0.05", bruno);
        byPercentages.put(
                "split",
                Map.of(
                        "method",
                        "PERCENTAGE",
                        "shares",
                        List.of(
                                Map.of("memberId", carla.id(), "percentage", "50"),
                                Map.of("memberId", bruno.id(), "percentage", "50"))));
        assertThat(shares(json(add(carla, byPercentages)))).isEqualTo(Map.of(bruno.id(), "0.03", carla.id(), "0.02"));
    }

    @Test
    void turningItOffNeedsNothingLeftBetweenMembersToo() {
        turn(ana, true);
        add(ana, expense(ana, "10", bruno));

        assertProblem(turn(ana, false), 400, "finance.shared_account.not_settled");
        assertThat(isOnFor(bruno)).isTrue();

        record(bruno, transfer(bruno, ana, "10"));
        assertThat(turn(ana, false)).hasStatusOk();

        add(ana, expense(ana, "10", bruno));
        assertThat(turn(ana, false)).hasStatusOk();
    }

    @Test
    void nothingCanBeRecordedWithAnAccountThatIsOff() {
        assertProblem(add(ana, expense(ACCOUNT, "10", ana)), 400, "finance.shared_account.off");
        assertProblem(record(ana, transfer(ana, ACCOUNT, "10")), 400, "finance.shared_account.off");

        turn(ana, true);
        turn(ana, false);

        assertProblem(add(ana, expense(ACCOUNT, "10", ana)), 400, "finance.shared_account.off");
        assertProblem(record(ana, transfer(ACCOUNT, ana, "10")), 400, "finance.shared_account.off");
        assertThat(ana.get(space("/positions"))).bodyJson().isEqualTo("[]");
    }

    @Test
    void oldRecordsOfTheAccountAreLockedWhileItIsOff() {
        turn(ana, true);
        var bill = space("/entries/"
                + json(add(ana, expense(ACCOUNT, "10", ana))).get("id").asString());
        var filled = space("/transfers/"
                + json(record(ana, transfer(ana, ACCOUNT, "10"))).get("id").asString());
        var own = space(
                "/entries/" + json(add(ana, expense(ana, "5", ana))).get("id").asString());
        turn(ana, false);

        for (var body : List.of(expense(ACCOUNT, "20", ana), expense(ana, "20", ana))) {
            assertProblem(ana.put(bill, body), 400, "finance.shared_account.off");
        }
        for (var body : List.of(transfer(ana, ACCOUNT, "20"), transfer(ana, bruno, "20"))) {
            assertProblem(ana.put(filled, body), 400, "finance.shared_account.off");
        }
        assertProblem(ana.put(own, expense(ACCOUNT, "5", ana)), 400, "finance.shared_account.off");
        assertProblem(ana.delete(bill), 400, "finance.shared_account.off");
        assertProblem(ana.delete(filled), 400, "finance.shared_account.off");
        assertThat(ana.get(space("/positions"))).bodyJson().isEqualTo("[]");

        turn(ana, true);
        assertThat(json(ana.put(bill, expense(bruno, "20", ana)))
                        .get("paidFromSharedAccount")
                        .asBoolean())
                .isFalse();
        assertThat(ana.delete(filled)).hasStatus(204);
        assertThat(positions("EUR")).containsExactly("-20.00", "20.00");
    }

    @Test
    void savingAgainStoresItOnce() {
        turn(ana, true);
        var bill = expense(ACCOUNT, "10", ana);
        var filled = transfer(ana, ACCOUNT, "4");

        assertThat(json(add(ana, bill))).isEqualTo(json(add(ana, bill)));
        assertThat(json(record(ana, filled))).isEqualTo(json(record(ana, filled)));
        assertThat(positions("EUR")).containsExactly("-6.00", "0.00");

        bill.put("payerId", bruno.id());
        bill.put("paidFromSharedAccount", false);
        add(ana, bill);
        assertThat(positions("EUR")).containsExactly("-6.00", "10.00");
    }

    @Test
    void aMissingPersonNeedsTheAccountAndNeverComesWithIt() {
        turn(ana, true);
        var noPayer = expense(ana, "10", ana);
        noPayer.remove("payerId");
        var twoPayers = expense(ana, "10", ana);
        twoPayers.put("paidFromSharedAccount", true);
        var noSender = transfer(ACCOUNT, ana, "10");
        noSender.put("fromSharedAccount", false);
        var twoSenders = transfer(ACCOUNT, ana, "10");
        twoSenders.put("fromId", bruno.id());
        var twoReceivers = transfer(ana, ACCOUNT, "10");
        twoReceivers.put("toId", bruno.id());

        assertProblem(add(ana, noPayer), 400, "finance.entry.payer_missing");
        assertProblem(add(ana, twoPayers), 400, "finance.entry.payer_ambiguous");
        assertProblem(record(ana, noSender), 400, "finance.transfer.person_missing");
        assertProblem(record(ana, twoSenders), 400, "finance.transfer.person_ambiguous");
        assertProblem(record(ana, twoReceivers), 400, "finance.transfer.person_ambiguous");
        assertProblem(record(ana, transfer(ACCOUNT, ACCOUNT, "10")), 400, "finance.transfer.same_person");
        assertProblem(record(ana, transfer(ACCOUNT, api.signUp("stranger"), "10")), 400, "finance.transfer.not_member");
    }

    @Test
    void aPersonalEntryIsNeverPaidFromIt() {
        var body = expense(ACCOUNT, "10", ana);
        body.put("categoryId", ana.category("EXPENSE", "GROCERIES"));
        body.remove("split");

        assertProblem(ana.post(ana.space("/entries"), body), 400, "finance.entry.split_not_in_household");
        body.remove("paidFromSharedAccount");
        assertThat(json(ana.post(ana.space("/entries"), body))
                        .get("paidFromSharedAccount")
                        .asBoolean())
                .isFalse();
    }

    @Test
    void turningItOffWhileAnExpenseIsPaidFromItNeverKeepsBoth() throws Exception {
        whileItIsTurnedOff(() -> add(bruno, expense(ACCOUNT, "10", ana)), 201);
    }

    @Test
    void turningItOffWhileATransferUsesItNeverKeepsBoth() throws Exception {
        whileItIsTurnedOff(() -> record(bruno, transfer(ACCOUNT, bruno, "10")), 201);
    }

    @Test
    void turningItOffWhileAnExpenseChangesOrGoesNeverKeepsBoth() throws Exception {
        turn(ana, true);
        var bill = expense(ACCOUNT, "10", ana);
        json(record(ana, transfer(ana, ACCOUNT, "10")));

        // Saving with the same save ID changes the expense that is there, or adds it again.
        whileItIsTurnedOff(() -> bruno.delete(only("entries")), 204, () -> json(add(ana, bill)));
        whileItIsTurnedOff(() -> bruno.put(only("entries"), expense(ana, "10", ana)), 200, () -> json(add(ana, bill)));
    }

    @Test
    void turningItOffWhileATransferOfItChangesOrGoesNeverKeepsBoth() throws Exception {
        turn(ana, true);
        var filled = transfer(ana, ACCOUNT, "10");
        json(add(ana, expense(ACCOUNT, "10", ana)));

        whileItIsTurnedOff(() -> bruno.delete(only("transfers")), 204, () -> json(record(ana, filled)));
        whileItIsTurnedOff(
                () -> bruno.put(only("transfers"), transfer(ana, ACCOUNT, "20")), 200, () -> json(record(ana, filled)));
        whileItIsTurnedOff(
                () -> bruno.put(only("transfers"), transfer(ana, bruno, "10")), 200, () -> json(record(ana, filled)));
    }

    @Test
    void turningItOffWhileARecordChangesToItNeverKeepsBoth() throws Exception {
        var own = expense(bruno, "10", ana);
        var paidBack = transfer(ana, bruno, "10");
        Runnable settle = () -> {
            json(add(ana, own));
            json(record(ana, paidBack));
        };

        whileItIsTurnedOff(() -> bruno.put(only("entries"), expense(ACCOUNT, "10", ana)), 200, settle);
        whileItIsTurnedOff(() -> bruno.put(only("transfers"), transfer(ana, ACCOUNT, "10")), 200, settle);
    }

    private String only(String kind) {
        var records = json(ana.get(space("/entries"))).get(kind);
        assertThat(records).hasSize(1);
        return space("/" + kind + "/" + records.get(0).get("id").asString());
    }

    private void whileItIsTurnedOff(Callable<MvcTestResult> use, int used) throws Exception {
        whileItIsTurnedOff(use, used, () -> {
            for (var kind : List.of("entries", "transfers")) {
                for (var each : json(ana.get(space("/entries"))).get(kind)) {
                    assertThat(ana.delete(
                                    space("/" + kind + "/" + each.get("id").asString())))
                            .hasStatus(204);
                }
            }
        });
    }

    /** Before each try, the account is on and everything is settled. */
    private void whileItIsTurnedOff(Callable<MvcTestResult> use, int used, Runnable settle) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 20; i++) {
                turn(ana, true);
                settle.run();
                var start = new CyclicBarrier(2);
                var using = executor.submit(() -> {
                    start.await();
                    return use.call();
                });
                var turningOff = executor.submit(() -> {
                    start.await();
                    return turn(ana, false);
                });

                if (using.get().getResponse().getStatus() == used) {
                    assertProblem(turningOff.get(), 400, "finance.shared_account.not_settled");
                } else {
                    assertProblem(using.get(), 400, "finance.shared_account.off");
                    assertThat(turningOff.get()).hasStatusOk();
                }
            }
        }
    }

    /** Leaving is not possible yet. */
    private void remove(TestApi.Person person) {
        for (var table : List.of("household_member", "membership")) {
            jdbc.sql("delete from " + table + " where user_id = :user and space_id = :space")
                    .param("user", UUID.fromString(person.id()))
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

    private MvcTestResult turn(TestApi.Person person, boolean on) {
        return person.put(space("/shared-account"), Map.of("enabled", on));
    }

    private boolean isOnFor(TestApi.Person person) {
        return json(person.get(space("/shared-account"))).get("enabled").asBoolean();
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }

    private MvcTestResult add(TestApi.Person by, Map<String, Object> expense) {
        return by.post(space("/entries"), expense);
    }

    private MvcTestResult record(TestApi.Person by, Map<String, Object> transfer) {
        return by.post(space("/transfers"), transfer);
    }

    private Map<String, Object> expense(TestApi.Person payer, String amount, TestApi.Person... split) {
        var body = new HashMap<String, Object>(Map.of(
                "saveId",
                UUID.randomUUID(),
                "kind",
                "EXPENSE",
                "amount",
                amount,
                "currency",
                "EUR",
                "date",
                "2026-12-20",
                "categoryId",
                groceries(),
                "split",
                Map.of(
                        "method",
                        "EQUAL",
                        "memberIds",
                        Stream.of(split).map(TestApi.Person::id).toList())));
        if (payer == ACCOUNT) {
            body.put("paidFromSharedAccount", true);
        } else {
            body.put("payerId", payer.id());
        }
        return body;
    }

    private static Map<String, Object> transfer(TestApi.Person from, TestApi.Person to, String amount) {
        var body = new HashMap<String, Object>(
                Map.of("saveId", UUID.randomUUID(), "amount", amount, "currency", "EUR", "date", "2026-12-20"));
        body.put("fromId", from == ACCOUNT ? null : from.id());
        body.put("fromSharedAccount", from == ACCOUNT);
        body.put("toId", to == ACCOUNT ? null : to.id());
        body.put("toSharedAccount", to == ACCOUNT);
        return body;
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

    private JsonNode toSettleIn(String currency) {
        return json(ana.get(space("/positions")))
                .valueStream()
                .filter(each -> each.get("currency").asString().equals(currency))
                .findFirst()
                .orElseThrow();
    }

    /** In the order the members joined. */
    private List<String> positions(String currency) {
        return toSettleIn(currency)
                .get("positions")
                .valueStream()
                .map(each -> each.get("amount").asString())
                .toList();
    }

    private BigDecimal sumOfPositions() {
        return positions("EUR").stream().map(BigDecimal::new).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private List<List<String>> suggestions(String currency) {
        return toSettleIn(currency)
                .get("suggestedTransfers")
                .valueStream()
                .map(each -> List.of(
                        side(each, "from"), side(each, "to"), each.get("amount").asString()))
                .toList();
    }

    private static String side(JsonNode suggested, String side) {
        var isAccount = suggested.get(side + "SharedAccount").asBoolean();
        assertThat(suggested.get(side + "Id").isNull()).isEqualTo(isAccount);
        return isAccount ? "account" : suggested.get(side + "Id").asString();
    }

    private static List<String> suggestion(TestApi.Person from, TestApi.Person to, String amount) {
        return List.of(from == ACCOUNT ? "account" : from.id(), to == ACCOUNT ? "account" : to.id(), amount);
    }

    private void recordAllSuggestions() {
        for (var each : json(ana.get(space("/positions")))) {
            for (var suggested : each.get("suggestedTransfers")) {
                var body = new HashMap<String, Object>();
                suggested.propertyStream().forEach(field -> body.put(field.getKey(), field.getValue()));
                body.put("saveId", UUID.randomUUID());
                body.put("currency", each.get("currency"));
                body.put("date", "2026-12-20");
                assertThat(record(ana, body)).hasStatus(201);
            }
        }
    }

    private static Map<String, String> shares(JsonNode expense) {
        var shares = new HashMap<String, String>();
        for (var share : expense.get("split").get("shares")) {
            shares.put(share.get("memberId").asString(), share.get("amount").asString());
        }
        return shares;
    }
}
