package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class UsualSplitIntegrationTests {

    @Autowired
    TestApi api;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String household;

    @BeforeEach
    void twoPeopleLiveTogether() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        household = json(ana.post("/api/households", Map.of("name", "Home", "displayName", "Ana")))
                .get("id")
                .asString();
        join(bruno, "Bruno");
    }

    @Test
    void itStartsEqualForEveryone() {
        assertUsual("EQUAL", false, share(ana, null), share(bruno, null));
    }

    @Test
    void anyMemberCanSetIt() {
        var set = json(set(bruno, sixtyForty()));

        assertThat(set).isEqualTo(usual(ana));
        assertUsual("PERCENTAGE", false, share(ana, "60"), share(bruno, "40"));

        assertThat(set(ana, equally(List.of(bruno), ana, bruno))).hasStatusOk();
        assertUsual("EQUAL", false, share(bruno, null));
    }

    @Test
    void itNeverChangesExpenses() {
        var expense = json(ana.post(space("/entries"), expense()));

        set(ana, sixtyForty());

        assertThat(json(ana.get(space("/entries"))).get("entries")).containsExactly(expense);
    }

    @Test
    void itGoesBackToEqualWhenSomeoneJoins() {
        set(ana, sixtyForty());
        var carla = api.signUp("carla");

        join(carla, "Carla");

        assertUsual("EQUAL", true, share(ana, null), share(bruno, null), share(carla, null));
        assertThat(usual(carla)).isEqualTo(usual(ana));

        assertThat(set(carla, equally(List.of(ana, bruno, carla), ana, bruno, carla)))
                .hasStatusOk();
        assertUsual("EQUAL", false, share(ana, null), share(bruno, null), share(carla, null));
    }

    @Test
    void nobodyIsToldAboutASplitThatWasAlreadyEqual() {
        set(ana, equally(List.of(ana, bruno), ana, bruno));
        var carla = api.signUp("carla");

        join(carla, "Carla");

        assertUsual("EQUAL", false, share(ana, null), share(bruno, null), share(carla, null));
    }

    @Test
    void itGoesBackToEqualWhenSomeoneLeaves() {
        set(ana, sixtyForty());

        leave(bruno);

        assertUsual("EQUAL", true, share(ana, null));
    }

    @Test
    void itStaysEqualAfterSomeoneJoinsAndLeavesAgain() {
        for (var split : List.of(sixtyForty(), equally(List.of(ana), ana, bruno))) {
            set(ana, split);
            var carla = api.signUp("carla");
            join(carla, "Carla");
            leave(carla);

            assertUsual("EQUAL", true, share(ana, null), share(bruno, null));

            assertThat(set(bruno, equally(List.of(ana, bruno), ana, bruno))).hasStatusOk();
            assertUsual("EQUAL", false, share(ana, null), share(bruno, null));
        }
    }

    @Test
    void itStaysEqualWhenWhoeverItWasSetForComesBack() {
        set(ana, sixtyForty());
        leave(bruno);
        join(bruno, "Bruno");

        assertUsual("EQUAL", true, share(ana, null), share(bruno, null));

        set(ana, sixtyForty());
        assertUsual("PERCENTAGE", false, share(ana, "60"), share(bruno, "40"));
    }

    @Test
    void nobodyIsToldWhenAnEqualSplitStaysEqualWithoutWhoeverLeft() {
        set(ana, equally(List.of(ana, bruno), ana, bruno));
        leave(bruno);

        assertUsual("EQUAL", false, share(ana, null));
    }

    @Test
    void settingItWhileSomeoneLeavesNeverBringsItBack() throws Exception {
        for (int i = 0; i < 20; i++) {
            var start = new CyclicBarrier(2);
            try (var executor = Executors.newFixedThreadPool(2)) {
                var setting = executor.submit(() -> {
                    start.await();
                    return set(ana, sixtyForty());
                });
                var leaving = executor.submit(() -> {
                    start.await();
                    return leave(bruno);
                });
                assertThat(leaving.get()).hasStatus(204);
                if (setting.get().getResponse().getStatus() != 200) {
                    assertProblem(setting.get(), 400, "finance.entry.split_not_member");
                }
            }
            join(bruno, "Bruno");
            assertThat(usual(ana).get("method").asString()).isEqualTo("EQUAL");
        }
    }

    @Test
    void someoneWhoJoinsWhileItIsSetIsNotLeftOut() {
        var carla = api.signUp("carla");
        join(carla, "Carla");

        // Ana's screen did not show Carla yet.
        assertThat(json(set(ana, sixtyForty())).get("wasReset").asBoolean()).isTrue();

        assertUsual("EQUAL", true, share(ana, null), share(bruno, null), share(carla, null));
    }

    @Test
    void setAtTheSameTimeTheLastOneWinsAndNothingIsMixed() throws Exception {
        var splits = List.of(
                sixtyForty(),
                percentages("10", "90"),
                equally(List.of(ana), ana, bruno),
                equally(List.of(ana, bruno), ana, bruno));
        var start = new CyclicBarrier(splits.size());
        var results = new ArrayList<Future<MvcTestResult>>();
        try (var executor = Executors.newFixedThreadPool(splits.size())) {
            for (var split : splits) {
                results.add(executor.submit(() -> {
                    start.await();
                    return set(ana, split);
                }));
            }
        }

        var answers = new ArrayList<JsonNode>();
        for (var result : results) {
            answers.add(json(result.get()));
        }
        assertThat(usual(bruno)).isIn(answers);
    }

    @Test
    void itMustAddUpBetweenMembers() {
        var stranger = api.signUp("stranger");
        var exact = Map.of(
                "method",
                "EXACT",
                "shares",
                List.of(Map.of("memberId", ana.id(), "amount", "5")),
                "householdMemberIds",
                ids(ana, bruno));

        assertProblem(set(ana, percentages("60", "39")), 400, "finance.entry.split_not_adding_up");
        assertProblem(set(ana, exact), 400, "finance.usual_split.exact_amounts");
        assertProblem(set(ana, equally(List.of(), ana, bruno)), 400, "finance.entry.split_empty");
        assertProblem(set(ana, equally(List.of(stranger), ana, bruno)), 400, "finance.entry.split_not_member");
        assertProblem(set(ana, equally(List.of(ana), ana, bruno, stranger)), 400, "finance.entry.split_not_member");
        assertProblem(set(ana, Map.of()), 400, "finance.entry.split_missing");
        assertUsual("EQUAL", false, share(ana, null), share(bruno, null));
    }

    @Test
    void onlyMembersOfAHouseholdHaveOne() {
        var stranger = api.signUp("stranger");

        assertProblem(stranger.get(space("/usual-split")), 404, "identity.space.not_found");
        assertProblem(set(stranger, sixtyForty()), 404, "identity.space.not_found");
        assertProblem(ana.get(ana.space("/usual-split")), 404, "finance.usual_split.not_in_household");
        assertProblem(ana.put(ana.space("/usual-split"), sixtyForty()), 404, "finance.usual_split.not_in_household");
    }

    private void assertUsual(String method, boolean wasReset, Share... shares) {
        var usual = usual(ana);
        assertThat(usual.get("method").asString()).isEqualTo(method);
        assertThat(usual.get("wasReset").asBoolean()).isEqualTo(wasReset);
        assertThat(usual.get("shares").valueStream())
                .map(share -> new Share(
                        share.get("memberId").asString(),
                        share.get("percentage").asString(null)))
                .containsExactlyInAnyOrder(shares);
    }

    private record Share(String memberId, String percentage) {}

    private static Share share(TestApi.Person person, String percentage) {
        return new Share(person.id(), percentage);
    }

    private JsonNode usual(TestApi.Person person) {
        return json(person.get(space("/usual-split")));
    }

    private MvcTestResult set(TestApi.Person person, Map<String, Object> split) {
        return person.put(space("/usual-split"), split);
    }

    private Map<String, Object> sixtyForty() {
        return percentages("60", "40");
    }

    private Map<String, Object> percentages(String anas, String brunos) {
        return Map.of(
                "method",
                "PERCENTAGE",
                "shares",
                List.of(
                        Map.of("memberId", ana.id(), "percentage", anas),
                        Map.of("memberId", bruno.id(), "percentage", brunos)),
                "householdMemberIds",
                ids(ana, bruno));
    }

    private static Map<String, Object> equally(List<TestApi.Person> people, TestApi.Person... household) {
        return Map.of(
                "method",
                "EQUAL",
                "memberIds",
                people.stream().map(TestApi.Person::id).toList(),
                "householdMemberIds",
                ids(household));
    }

    private static List<String> ids(TestApi.Person... people) {
        return Arrays.stream(people).map(TestApi.Person::id).toList();
    }

    private Map<String, Object> expense() {
        var categoryId = json(ana.get(space("/categories"))).get(0).get("id").asString();
        return Map.of(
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
                categoryId,
                "payerId",
                ana.id(),
                "split",
                Map.of("method", "EQUAL", "memberIds", ids(ana, bruno)));
    }

    private MvcTestResult leave(TestApi.Person person) {
        return person.delete(space("/members/" + person.id()));
    }

    private void join(TestApi.Person person, String displayName) {
        var secret =
                json(ana.post(space("/invitations"), Map.of())).get("secret").asString();
        assertThat(person.post("/api/invitations/join", Map.of("secret", secret, "displayName", displayName)))
                .hasStatusOk();
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }
}
