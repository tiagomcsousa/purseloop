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
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
@ExtendWith(OutputCaptureExtension.class)
class DepartureIntegrationTests {

    private static final TestApi.Person ACCOUNT = null;
    private static final String NOT_SETTLED = "finance.member.not_settled";
    private static final int TRIES = 20;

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
    void anaOwnsAHouseholdWithBrunoAndCarla() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        carla = api.signUp("carla");
        household = json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                .get("id")
                .asString();
        join(bruno, "Bruno");
        join(carla, "Carla");
        groceries = json(ana.get(space("/categories")))
                .valueStream()
                .filter(category -> category.get("starterKey").asString().equals("GROCERIES"))
                .findFirst()
                .orElseThrow()
                .get("id")
                .asString();
    }

    @Test
    void whoeverIsBehindOrAheadCannotLeaveOrBeRemoved() {
        add(ana, expense(bruno, "10", carla));

        for (var person : List.of(bruno, carla)) {
            assertProblem(leave(person), 400, NOT_SETTLED);
            assertProblem(remove(ana, person), 400, NOT_SETTLED);
        }

        record(ana, transfer(carla, bruno, "9.99"));
        assertProblem(leave(carla), 400, NOT_SETTLED);
        record(ana, transfer(carla, bruno, "0.01"));
        assertThat(leave(carla)).hasStatus(204);
        assertThat(remove(ana, bruno)).hasStatus(204);
    }

    @Test
    void whatTheOthersOweEachOtherDoesNotMatter() {
        add(ana, expense(ana, "10", carla));

        assertThat(leave(bruno)).hasStatus(204);
        assertThat(positions()).isEqualTo(Map.of(ana.id(), "10.00", carla.id(), "-10.00"));
    }

    @Test
    void everyCurrencyMustBeSettled() {
        var pounds = expense(bruno, "10", ana);
        pounds.put("currency", "GBP");
        add(ana, pounds);
        add(ana, expense(ana, "10", bruno));
        record(ana, transfer(bruno, ana, "10"));

        assertProblem(leave(bruno), 400, NOT_SETTLED);

        var back = transfer(ana, bruno, "10");
        back.put("currency", "GBP");
        record(ana, back);
        assertThat(leave(bruno)).hasStatus(204);
    }

    @Test
    void whatIsLeftWithTheSharedAccountMustBeSettledToo() {
        turnOnTheSharedAccount();
        add(ana, expense(ACCOUNT, "10", bruno));
        record(ana, transfer(carla, ACCOUNT, "5"));

        assertProblem(leave(bruno), 400, NOT_SETTLED);
        assertProblem(remove(ana, carla), 400, NOT_SETTLED);

        record(ana, transfer(bruno, ACCOUNT, "10"));
        record(ana, transfer(ACCOUNT, carla, "5"));
        assertThat(leave(bruno)).hasStatus(204);
        assertThat(remove(ana, carla)).hasStatus(204);
    }

    @Test
    void anExpenseIsLockedForEachWayOfBeingInvolved() {
        var paid = json(add(ana, expense(bruno, "10", ana)));
        var shared = json(add(ana, expense(ana, "10", ana, bruno)));
        // Rounded down to nothing, but still a share.
        var nothing = json(add(ana, expense(ana, "0.01", ana, bruno)));
        var onlyAdded = json(add(bruno, expense(ana, "10", ana, carla)));
        record(ana, transfer(ana, bruno, "5"));
        assertThat(json(ana.get(uri(paid))).get("locked").asBoolean()).isFalse();
        assertThat(leave(bruno)).hasStatus(204);

        for (var locked : List.of(paid, shared, nothing)) {
            assertThat(json(ana.get(uri(locked))).get("locked").asBoolean()).isTrue();
            assertProblem(ana.put(uri(locked), expense(ana, "20", ana)), 400, "finance.entry.locked");
            assertProblem(carla.delete(uri(locked)), 400, "finance.entry.locked");
        }
        assertThat(lockedIn("entries", ana)).containsExactlyInAnyOrder(id(paid), id(shared), id(nothing));
        assertThat(json(ana.put(uri(onlyAdded), expense(ana, "20", ana, carla)))
                        .get("locked")
                        .asBoolean())
                .isFalse();
        assertThat(carla.delete(uri(onlyAdded))).hasStatus(204);
    }

    @Test
    void aTransferIsLockedOnEitherSide() {
        turnOnTheSharedAccount();
        var made = json(record(ana, transfer(bruno, ana, "10")));
        var received = json(record(ana, transfer(ana, bruno, "10")));
        var added = json(record(ana, transfer(bruno, ACCOUNT, "10")));
        var takenOut = json(record(ana, transfer(ACCOUNT, bruno, "10")));
        var onlyAdded = json(record(bruno, transfer(ana, carla, "10")));
        var withAccount = json(record(bruno, transfer(ana, ACCOUNT, "10")));
        assertThat(made.get("locked").asBoolean()).isFalse();
        assertThat(leave(bruno)).hasStatus(204);

        for (var locked : List.of(made, received, added, takenOut)) {
            assertProblem(ana.put(uri(locked), transfer(ana, carla, "20")), 400, "finance.transfer.locked");
            assertProblem(carla.delete(uri(locked)), 400, "finance.transfer.locked");
        }
        assertThat(lockedIn("transfers", carla))
                .containsExactlyInAnyOrder(id(made), id(received), id(added), id(takenOut));
        // Also for the user's own transfers in the personal space.
        assertThat(json(ana.get(ana.space("/entries"))).get("transfers").valueStream())
                .filteredOn(transfer -> transfer.get("locked").asBoolean())
                .hasSize(2);
        assertThat(ana.put(uri(onlyAdded), transfer(ana, carla, "20"))).hasStatusOk();
        assertThat(ana.delete(uri(withAccount))).hasStatus(204);
    }

    @Test
    void savingAgainDoesNotChangeWhatIsLocked() {
        var expense = expense(ana, "10", ana, bruno);
        var transfer = transfer(bruno, ana, "5");
        add(ana, expense);
        record(ana, transfer);
        assertThat(leave(bruno)).hasStatus(204);

        assertProblem(ana.post(space("/entries"), expense), 400, "finance.entry.locked");
        assertProblem(ana.post(space("/transfers"), transfer), 400, "finance.transfer.locked");
        expense.put("split", equally(ana));
        assertProblem(ana.post(space("/entries"), expense), 400, "finance.entry.locked");
        assertThat(json(ana.get(space("/positions")))).isEmpty();
    }

    @Test
    void formerMembersCannotBeInNewOrChangedRecords() {
        var expense = json(add(ana, expense(ana, "10", ana)));
        var transfer = json(record(ana, transfer(ana, carla, "10")));
        leave(bruno);

        assertProblem(ana.put(uri(expense), expense(bruno, "10", ana)), 400, "finance.entry.payer_not_member");
        assertProblem(ana.put(uri(expense), expense(ana, "10", bruno)), 400, "finance.entry.split_not_member");
        assertProblem(ana.put(uri(transfer), transfer(ana, bruno, "10")), 400, "finance.transfer.not_member");
        assertProblem(ana.post(space("/transfers"), transfer(bruno, ana, "10")), 400, "finance.transfer.not_member");
    }

    @Test
    void joiningAgainUnlocksThemAndCountsEachShareOnce() {
        var expense = json(add(ana, expense(ana, "10", ana, bruno)));
        var paid = json(record(ana, transfer(bruno, ana, "5")));
        leave(bruno);
        assertThat(spent(bruno)).isEqualTo("5.00");

        join(bruno, "Bruno");

        assertThat(spent(bruno)).isEqualTo("5.00");
        assertThat(json(bruno.get(bruno.space("/entries"))).get("shares")).hasSize(1);
        assertThat(json(bruno.get(bruno.space("/entries"))).get("transfers")).hasSize(1);
        assertThat(lockedIn("entries", ana)).isEmpty();
        assertThat(lockedIn("transfers", ana)).isEmpty();
        assertThat(bruno.put(uri(expense), expense(ana, "20", ana, bruno))).hasStatusOk();
        assertThat(bruno.delete(uri(paid))).hasStatus(204);
        assertThat(positions()).isEqualTo(Map.of(ana.id(), "10.00", bruno.id(), "-10.00", carla.id(), "0.00"));
    }

    @Test
    void sharesOfAnEarlierHouseholdStayNextToThoseOfTheNextOne() {
        add(ana, expense(ana, "10", ana, bruno));
        record(ana, transfer(bruno, ana, "5"));
        leave(bruno);
        json(bruno.post("/api/households", Map.of("name", "Flat", "displayName", "Bruno")));

        var personal = json(bruno.get(bruno.space("/entries")));
        assertThat(personal.get("shares")).hasSize(1);
        assertThat(personal.get("transfers")).isEmpty();
        assertThat(spent(bruno)).isEqualTo("5.00");
    }

    @Test
    void addingAnExpenseForSomeoneWhoLeavesNeverKeepsBoth() throws Exception {
        whileBrunoLeaves(
                () -> {},
                () -> ana.post(space("/entries"), expense(ana, "10", bruno)),
                201,
                400,
                "finance.entry.split_not_member");
        whileBrunoLeaves(
                () -> {},
                () -> ana.post(space("/entries"), expense(bruno, "10", ana)),
                201,
                400,
                "finance.entry.payer_not_member");
    }

    @Test
    void addingAnExpenseByWhoeverLeavesNeverKeepsBoth() throws Exception {
        whileBrunoLeaves(
                () -> {},
                () -> bruno.post(space("/entries"), expense(ana, "10", bruno)),
                201,
                404,
                "identity.space.not_found");
    }

    @Test
    void changingOrDeletingAnExpenseOfSomeoneWhoLeavesNeverKeepsBoth() throws Exception {
        var expense = expense(ana, "10", bruno);
        var paidBack = transfer(bruno, ana, "10");
        Runnable settled = () -> {
            add(ana, expense);
            record(ana, paidBack);
        };

        whileBrunoLeaves(
                settled, () -> ana.put(only("entries"), expense(ana, "20", bruno)), 200, 400, "finance.entry.locked");
        whileBrunoLeaves(settled, () -> carla.delete(only("entries")), 204, 400, "finance.entry.locked");
        whileBrunoLeaves(
                settled,
                () -> bruno.put(only("entries"), expense(ana, "20", bruno)),
                200,
                404,
                "identity.space.not_found");
        whileBrunoLeaves(settled, () -> bruno.delete(only("entries")), 204, 404, "identity.space.not_found");
    }

    @Test
    void recordingATransferOfSomeoneWhoLeavesNeverKeepsBoth() throws Exception {
        whileBrunoLeaves(
                () -> {},
                () -> ana.post(space("/transfers"), transfer(ana, bruno, "10")),
                201,
                400,
                "finance.transfer.not_member");
        whileBrunoLeaves(
                () -> {},
                () -> bruno.post(space("/transfers"), transfer(bruno, ana, "10")),
                201,
                404,
                "identity.space.not_found");
    }

    @Test
    void changingOrDeletingATransferOfSomeoneWhoLeavesNeverKeepsBoth() throws Exception {
        var expense = expense(ana, "10", bruno);
        var paidBack = transfer(bruno, ana, "10");
        Runnable settled = () -> {
            add(ana, expense);
            record(ana, paidBack);
        };

        whileBrunoLeaves(
                settled,
                () -> ana.put(only("transfers"), transfer(bruno, ana, "5")),
                200,
                400,
                "finance.transfer.locked");
        whileBrunoLeaves(settled, () -> carla.delete(only("transfers")), 204, 400, "finance.transfer.locked");
        whileBrunoLeaves(settled, () -> bruno.delete(only("transfers")), 204, 404, "identity.space.not_found");
    }

    @Test
    void closingKeepsThePersonalSummariesAndDeletesTheTransfers() {
        var custom = json(ana.post(
                        space("/categories"),
                        Map.of(
                                "saveId",
                                UUID.randomUUID(),
                                "kind",
                                "EXPENSE",
                                "name",
                                "Pets",
                                "icon",
                                "DOTS",
                                "colour",
                                "GREY")))
                .get("id")
                .asString();
        var pets = expense(bruno, "7", ana, bruno);
        pets.put("categoryId", custom);
        add(ana, pets);
        add(ana, expense(ana, "10", ana, bruno, carla));
        settleWithTransfers();
        var before = List.of(summary(ana), summary(bruno), summary(carla));
        var shares = List.of(shares(ana), shares(bruno), shares(carla));
        leave(bruno);
        leave(carla);

        assertThat(close(ana)).hasStatus(204);

        assertThat(List.of(summary(ana), summary(bruno), summary(carla))).isEqualTo(before);
        assertThat(List.of(shares(ana), shares(bruno), shares(carla))).isEqualTo(shares);
        assertThat(shares(ana)).hasSize(2);
        assertThat(json(ana.get(ana.space("/entries"))).get("transfers")).isEmpty();
        assertThat(transfersStored()).isZero();
        assertProblem(ana.get(space("/entries")), 404, "identity.space.not_found");
    }

    @Test
    void theLastMemberMustSettleWithTheSharedAccountFirst() {
        turnOnTheSharedAccount();
        leave(bruno);
        leave(carla);
        record(ana, transfer(ana, ACCOUNT, "5"));

        assertProblem(close(ana), 400, NOT_SETTLED);
        assertThat(transfersStored()).isEqualTo(1);

        record(ana, transfer(ACCOUNT, ana, "5"));
        assertThat(close(ana)).hasStatus(204);
    }

    @Test
    void closingDeletesMoreTransfersThanFitInOneTransaction() {
        turnOnTheSharedAccount();
        leave(bruno);
        leave(carla);
        jdbc.sql("""
                insert into transfer (id, space_id, from_user_id, to_user_id, amount, currency, transfer_date,
                    added_by, save_id, changed_at)
                select gen_random_uuid(), :spaceId, case when n % 2 = 0 then :userId end,
                    case when n % 2 = 1 then :userId end, 1, 'EUR', date '2026-12-20', :userId, gen_random_uuid(), now()
                from generate_series(1, 3200) n
                """)
                .param("spaceId", UUID.fromString(household))
                .param("userId", UUID.fromString(ana.id()))
                .update();

        assertThat(close(ana)).hasStatus(204);

        assertThat(transfersStored()).isZero();
    }

    @Test
    void recordingSomethingWhileTheHouseholdClosesNeverKeepsBoth() throws Exception {
        turnOnTheSharedAccount();
        leave(bruno);
        leave(carla);
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < TRIES; i++) {
                var start = new CyclicBarrier(2);
                var recording = executor.submit(() -> {
                    start.await();
                    return ana.post(space("/transfers"), transfer(ana, ACCOUNT, "5"));
                });
                var closing = executor.submit(() -> {
                    start.await();
                    return close(ana);
                });

                if (recording.get().getResponse().getStatus() == 201) {
                    assertProblem(closing.get(), 400, NOT_SETTLED);
                    settleEverything();
                } else {
                    assertProblem(recording.get(), 404, "identity.space.not_found");
                    assertThat(closing.get()).hasStatus(204);
                    assertThat(transfersStored()).isZero();
                    household = json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                            .get("id")
                            .asString();
                    turnOnTheSharedAccount();
                }
            }
        }
    }

    @Test
    void nothingPrivateIsLogged(CapturedOutput output) {
        add(ana, expense(ana, "987.65", bruno));
        leave(bruno);
        remove(ana, bruno);

        assertThat(output).doesNotContain("987.65").doesNotContain("Bruno");
    }

    /** Before each try, everything is settled and Bruno is in the household. One of the two must fail. */
    private void whileBrunoLeaves(
            Runnable prepare, Callable<MvcTestResult> change, int changed, int refused, String refusal)
            throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < TRIES; i++) {
                settleEverything();
                prepare.run();
                var start = new CyclicBarrier(2);
                var changing = executor.submit(() -> {
                    start.await();
                    return change.call();
                });
                var byOwner = i % 2 == 0;
                var leaving = executor.submit(() -> {
                    start.await();
                    return byOwner ? remove(ana, bruno) : leave(bruno);
                });

                if (changing.get().getResponse().getStatus() == changed) {
                    assertProblem(leaving.get(), 400, NOT_SETTLED);
                } else {
                    assertProblem(changing.get(), refused, refusal);
                    assertThat(leaving.get()).hasStatus(204);
                    assertThat(json(ana.get(space("/positions")))).isEmpty();
                    join(bruno, "Bruno");
                }
            }
        }
        settleEverything();
    }

    private void settleEverything() {
        for (var kind : List.of("entries", "transfers")) {
            for (var each : json(ana.get(space("/entries"))).get(kind)) {
                assertThat(ana.delete(uri(each))).hasStatus(204);
            }
        }
    }

    private String only(String kind) {
        var records = json(ana.get(space("/entries"))).get(kind);
        assertThat(records).hasSize(1);
        return uri(records.get(0));
    }

    private void join(TestApi.Person person, String displayName) {
        var secret =
                json(ana.post(space("/invitations"), Map.of())).get("secret").asString();
        assertThat(person.post("/api/invitations/join", Map.of("secret", secret, "displayName", displayName)))
                .hasStatusOk();
    }

    private MvcTestResult leave(TestApi.Person person) {
        return remove(person, person);
    }

    private MvcTestResult close(TestApi.Person person) {
        return person.delete(space("/members/" + person.id() + "?closeHousehold=true"));
    }

    private void settleWithTransfers() {
        for (var suggested : json(ana.get(space("/positions"))).get(0).get("suggestedTransfers")) {
            var body = new HashMap<String, Object>(Map.of(
                    "saveId",
                    UUID.randomUUID(),
                    "amount",
                    suggested.get("amount").asString(),
                    "currency",
                    "EUR",
                    "date",
                    "2026-12-20"));
            body.put("fromId", suggested.get("fromId").asString());
            body.put("toId", suggested.get("toId").asString());
            record(ana, body);
        }
    }

    private int transfersStored() {
        return jdbc.sql("select count(*) from transfer where space_id = :spaceId")
                .param("spaceId", UUID.fromString(household))
                .query(Integer.class)
                .single();
    }

    private static JsonNode summary(TestApi.Person person) {
        return json(person.get(person.space("/summary?period=2026-12")));
    }

    private static JsonNode shares(TestApi.Person person) {
        return json(person.get(person.space("/entries"))).get("shares");
    }

    private MvcTestResult remove(TestApi.Person by, TestApi.Person person) {
        return by.delete(space("/members/" + person.id()));
    }

    private void turnOnTheSharedAccount() {
        assertThat(ana.put(space("/shared-account"), Map.of("enabled", true))).hasStatusOk();
    }

    private MvcTestResult add(TestApi.Person by, Map<String, Object> expense) {
        var added = by.post(space("/entries"), expense);
        assertThat(added).hasStatus(201);
        return added;
    }

    private MvcTestResult record(TestApi.Person by, Map<String, Object> transfer) {
        var recorded = by.post(space("/transfers"), transfer);
        assertThat(recorded).hasStatus(201);
        return recorded;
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
                groceries,
                "split",
                equally(split)));
        if (payer == ACCOUNT) {
            body.put("paidFromSharedAccount", true);
        } else {
            body.put("payerId", payer.id());
        }
        return body;
    }

    private static Map<String, Object> equally(TestApi.Person... people) {
        return Map.of(
                "method",
                "EQUAL",
                "memberIds",
                Stream.of(people).map(TestApi.Person::id).toList());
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

    private List<String> lockedIn(String kind, TestApi.Person member) {
        return json(member.get(space("/entries")))
                .get(kind)
                .valueStream()
                .filter(each -> each.get("locked").asBoolean())
                .map(DepartureIntegrationTests::id)
                .toList();
    }

    private Map<String, String> positions() {
        var positions = new HashMap<String, String>();
        for (var each : json(ana.get(space("/positions"))).get(0).get("positions")) {
            positions.put(each.get("memberId").asString(), each.get("amount").asString());
        }
        return positions;
    }

    private static String spent(TestApi.Person person) {
        return json(person.get(person.space("/summary?period=2026-12")))
                .get("totals")
                .get(0)
                .get("spent")
                .asString();
    }

    private static String id(JsonNode record) {
        return record.get("id").asString();
    }

    private String uri(JsonNode record) {
        return space((record.has("kind") ? "/entries/" : "/transfers/") + id(record));
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }
}
