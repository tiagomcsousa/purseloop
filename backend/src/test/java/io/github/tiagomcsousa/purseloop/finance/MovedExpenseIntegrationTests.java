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
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

/** Sharing a recorded personal expense: it moves to the household. */
@IntegrationTest
@ExtendWith(OutputCaptureExtension.class)
class MovedExpenseIntegrationTests {

    private static final int TRIES = 20;

    @Autowired
    TestApi api;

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
        join(bruno);
        groceries = json(ana.get(space("/categories")))
                .valueStream()
                .filter(category -> category.get("starterKey").asString().equals("GROCERIES"))
                .findFirst()
                .orElseThrow()
                .get("id")
                .asString();
    }

    @Test
    void aPersonalExpenseMovesToTheHouseholdAndOnlyTheShareStays() {
        var personal = personal(ana, "EXPENSE", "10.01");

        var moved = move(ana, personal, Map.of());

        assertThat(moved).hasStatus(201);
        var expense = json(moved);
        assertThat(expense.get("addedBy").asString()).isEqualTo(ana.id());
        assertThat(entries(bruno, household)).containsExactly(expense);
        assertThat(entries(ana, ana.spaceId())).isEmpty();
        var shares = json(ana.get(ana.space("/entries"))).get("shares");
        assertThat(shares).singleElement().satisfies(share -> {
            assertThat(share.get("entryId")).isEqualTo(expense.get("id"));
            assertThat(share.get("amount").asString()).isEqualTo("5.01");
        });
        assertThat(json(ana.get(ana.space("/summary?period=2026-12")))
                        .get("totals")
                        .get(0)
                        .get("spent")
                        .asString())
                .isEqualTo("5.01");
    }

    @Test
    void movingAgainAfterALostAnswerKeepsOneExpenseWithTheLatestDetails() {
        var personal = personal(ana, "EXPENSE", "10");
        var saveId = UUID.randomUUID();
        var first = json(move(ana, personal, Map.of("saveId", saveId)));

        var again = json(move(ana, personal, Map.of("saveId", saveId, "amount", "20")));

        assertThat(again.get("id")).isEqualTo(first.get("id"));
        assertThat(entries(ana, household)).containsExactly(again);
        assertThat(entries(ana, ana.spaceId())).isEmpty();
    }

    @Test
    void anExpenseThatMovedAndWasDeletedDoesNotComeBack() {
        var personal = personal(ana, "EXPENSE", "10");
        var saveId = UUID.randomUUID();
        var moved = json(move(ana, personal, Map.of("saveId", saveId)));
        assertThat(bruno.delete(space("/entries/" + id(moved)))).hasStatus(204);

        assertProblem(move(ana, personal, Map.of("saveId", saveId)), 404, "finance.entry.not_found");

        assertThat(entries(ana, household)).isEmpty();
    }

    @Test
    void itStaysPersonalWhenItCannotMove() {
        var personal = personal(ana, "EXPENSE", "10");
        var stranger = api.signUp("stranger");

        assertProblem(
                move(ana, personal, Map.of("categoryId", ana.category("EXPENSE", "OTHER"))),
                404,
                "finance.category.not_found");
        assertProblem(move(ana, personal, Map.of("payerId", stranger.id())), 400, "finance.entry.payer_not_member");
        assertProblem(move(ana, personal, Map.of("kind", "INCOME")), 400, "finance.entry.household_income");
        assertProblem(
                ana.post(ana.space("/entries"), moving(ana, personal, Map.of())),
                400,
                "finance.entry.move_not_to_household");

        assertThat(entries(ana, ana.spaceId())).containsExactly(personal);
        assertThat(entries(ana, household)).isEmpty();
    }

    @Test
    void itCanBePaidFromTheSharedAccountOnlyWhileThatIsOn() {
        var personal = personal(ana, "EXPENSE", "10");
        var paidByAccount = new HashMap<String, Object>(Map.of("paidFromSharedAccount", true));
        paidByAccount.put("payerId", null);

        assertProblem(move(ana, personal, paidByAccount), 400, "finance.shared_account.off");
        assertThat(entries(ana, ana.spaceId())).containsExactly(personal);

        assertThat(ana.put(space("/shared-account"), Map.of("enabled", true))).hasStatusOk();
        assertThat(move(ana, personal, paidByAccount)).hasStatus(201);
        assertThat(entries(ana, ana.spaceId())).isEmpty();
    }

    @Test
    void onlyTheUsersOwnPersonalEntriesCanMove() {
        var brunos = personal(bruno, "EXPENSE", "10");
        var shared = json(move(ana, personal(ana, "EXPENSE", "10"), Map.of()));

        assertProblem(move(ana, brunos, Map.of()), 404, "finance.entry.not_found");
        assertProblem(move(ana, shared, Map.of()), 404, "finance.entry.not_found");
        assertProblem(move(api.signUp("stranger"), brunos, Map.of()), 404, "identity.space.not_found");

        assertThat(entries(bruno, bruno.spaceId())).containsExactly(brunos);
        assertThat(entries(bruno, household)).containsExactly(shared);
    }

    @Test
    void movingItTwiceAtTheSameTimeKeepsOneExpense() throws Exception {
        for (int i = 0; i < TRIES; i++) {
            var personal = personal(ana, "EXPENSE", "10");
            var sameForm = moving(ana, personal, Map.of());
            // A request that is sent again, and another device.
            var results = atTheSameTime(List.of(
                    () -> ana.post(space("/entries"), sameForm),
                    () -> ana.post(space("/entries"), sameForm),
                    () -> move(ana, personal, Map.of())));

            assertThat(results)
                    .extracting(result -> result.getResponse().getStatus())
                    .containsOnly(201, 404);
            var left = entries(ana, household);
            assertThat(left).hasSize(1);
            assertThat(entries(ana, ana.spaceId())).isEmpty();
            assertThat(ana.delete(space("/entries/" + id(left.getFirst())))).hasStatus(204);
        }
    }

    @Test
    void movingItWhileItIsChangedOrDeletedNeverKeepsBothOrFails() throws Exception {
        for (int i = 0; i < TRIES; i++) {
            var personal = personal(ana, "EXPENSE", "10");
            var uri = ana.space("/entries/" + id(personal));
            var isDeleted = i % 2 == 0;
            var results = atTheSameTime(List.of(
                    () -> move(ana, personal, Map.of()), () -> isDeleted ? ana.delete(uri) : ana.put(uri, personal)));

            var hasMoved = results.getFirst().getResponse().getStatus() == 201;
            if (!hasMoved) assertProblem(results.getFirst(), 404, "finance.entry.not_found");
            assertThat(results.getLast().getResponse().getStatus()).isIn(200, 204, 404);
            assertThat(hasMoved || isDeleted).isTrue();
            assertThat(entries(ana, ana.spaceId())).isEmpty();
            var left = entries(ana, household);
            assertThat(left).hasSize(hasMoved ? 1 : 0);
            for (var each : left) {
                assertThat(ana.delete(space("/entries/" + id(each)))).hasStatus(204);
            }
        }
    }

    @Test
    void movingItForSomeoneWhoLeavesNeverKeepsBoth() throws Exception {
        for (int i = 0; i < TRIES; i++) {
            var personal = personal(ana, "EXPENSE", "10");
            var results = atTheSameTime(
                    List.of(() -> move(ana, personal, Map.of()), () -> bruno.delete(space("/members/" + bruno.id()))));

            if (results.getFirst().getResponse().getStatus() == 201) {
                assertProblem(results.getLast(), 400, "finance.member.not_settled");
                assertThat(entries(ana, ana.spaceId())).isEmpty();
                var moved = entries(ana, household).getFirst();
                assertThat(ana.delete(space("/entries/" + id(moved)))).hasStatus(204);
            } else {
                assertProblem(results.getFirst(), 400, "finance.entry.split_not_member");
                assertThat(entries(ana, ana.spaceId())).containsExactly(personal);
                assertThat(ana.delete(ana.space("/entries/" + id(personal)))).hasStatus(204);
                join(bruno);
            }
        }
    }

    @Test
    void nothingPrivateIsLogged(CapturedOutput output) {
        move(ana, personal(ana, "EXPENSE", "987.65"), Map.of("counterparty", "Secret Shop"));

        assertThat(output).doesNotContain("987.65").doesNotContain("Secret Shop");
    }

    private static List<MvcTestResult> atTheSameTime(List<Callable<MvcTestResult>> requests) throws Exception {
        var start = new CyclicBarrier(requests.size());
        var running = new ArrayList<Future<MvcTestResult>>();
        try (var executor = Executors.newFixedThreadPool(requests.size())) {
            for (var request : requests) {
                running.add(executor.submit(() -> {
                    start.await();
                    return request.call();
                }));
            }
        }
        var results = new ArrayList<MvcTestResult>();
        for (var each : running) {
            results.add(each.get());
        }
        return results;
    }

    private JsonNode personal(TestApi.Person person, String kind, String amount) {
        return json(person.post(
                person.space("/entries"),
                Map.of(
                        "saveId",
                        UUID.randomUUID(),
                        "kind",
                        kind,
                        "amount",
                        amount,
                        "currency",
                        "EUR",
                        "date",
                        "2026-12-19",
                        "categoryId",
                        person.category(kind, "OTHER"))));
    }

    private MvcTestResult move(TestApi.Person by, JsonNode personal, Map<String, Object> changes) {
        return by.post(space("/entries"), moving(by, personal, changes));
    }

    private Map<String, Object> moving(TestApi.Person by, JsonNode personal, Map<String, Object> changes) {
        var body = new HashMap<String, Object>(Map.of(
                "saveId",
                UUID.randomUUID(),
                "personalEntryId",
                id(personal),
                "kind",
                "EXPENSE",
                "amount",
                personal.get("amount").asString(),
                "currency",
                "EUR",
                "date",
                "2026-12-19",
                "categoryId",
                groceries,
                "payerId",
                by.id(),
                "split",
                equally(ana, bruno)));
        body.putAll(changes);
        return body;
    }

    private static Map<String, Object> equally(TestApi.Person... people) {
        return Map.of(
                "method",
                "EQUAL",
                "memberIds",
                Arrays.stream(people).map(TestApi.Person::id).toList());
    }

    private void join(TestApi.Person person) {
        var secret =
                json(ana.post(space("/invitations"), Map.of())).get("secret").asString();
        assertThat(person.post("/api/invitations/join", Map.of("secret", secret, "displayName", "Bruno")))
                .hasStatusOk();
    }

    private static List<JsonNode> entries(TestApi.Person person, String spaceId) {
        return json(person.get("/api/spaces/" + spaceId + "/entries"))
                .get("entries")
                .valueStream()
                .toList();
    }

    private static String id(JsonNode entry) {
        return entry.get("id").asString();
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }
}
