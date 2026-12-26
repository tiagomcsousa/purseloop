package io.github.tiagomcsousa.purseloop.identity;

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
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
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
class HouseholdIntegrationTests {

    @Autowired
    TestApi api;

    @Autowired
    JdbcClient jdbc;

    private TestApi.Person ana;
    private TestApi.Person bruno;

    @BeforeEach
    void signUp() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
    }

    @Test
    void theUserWhoCreatesAHouseholdOwnsIt() {
        var created = json(create(ana, "  Home ", " Ana "));

        assertThat(created.get("type").asString()).isEqualTo("HOUSEHOLD");
        assertThat(created.get("role").asString()).isEqualTo("OWNER");
        assertThat(created.get("name").asString()).isEqualTo("Home");
        assertThat(created.get("displayName").asString()).isEqualTo("Ana");
        assertThat(spaces(ana)).hasSize(2).contains(created);
    }

    @Test
    void thePersonalSpaceStaysFirstAndHasNoNames() {
        create(ana, "Home", "Ana");

        var personal = spaces(ana).getFirst();
        assertThat(personal.get("id").asString()).isEqualTo(ana.spaceId());
        assertThat(personal.get("name").isNull()).isTrue();
        assertThat(personal.get("displayName").isNull()).isTrue();
    }

    @Test
    void itStartsWithTheCurrencyOfThePersonalSpaceAndThenHasItsOwn() {
        ana.put(ana.space("/default-currency"), Map.of("currency", "GBP"));
        var household = json(create(ana, "Home", "Ana"));
        assertThat(household.get("defaultCurrency").asString()).isEqualTo("GBP");

        assertThat(ana.put(path(household, "/default-currency"), Map.of("currency", "CHF")))
                .hasStatus(204);

        assertThat(spaces(ana))
                .extracting(space -> space.get("defaultCurrency").asString())
                .containsExactly("GBP", "CHF");
    }

    @Test
    void creatingItAgainKeepsOneHouseholdWithTheLatestNames() {
        var first = json(create(ana, "Hmoe", "Ana"));
        var second = json(create(ana, "Home", "Ana T."));

        assertThat(second.get("id")).isEqualTo(first.get("id"));
        assertThat(second.get("name").asString()).isEqualTo("Home");
        assertThat(second.get("displayName").asString()).isEqualTo("Ana T.");
        assertThat(spaces(ana)).hasSize(2);
    }

    @Test
    void parallelRequestsCreateOneHousehold() throws Exception {
        int calls = 6;
        long before = households();
        var start = new CyclicBarrier(calls);
        var results = new ArrayList<Future<MvcTestResult>>();
        try (var executor = Executors.newFixedThreadPool(calls)) {
            Callable<MvcTestResult> creation = () -> {
                start.await();
                return create(ana, "Home", "Ana");
            };
            for (int i = 0; i < calls; i++) {
                results.add(executor.submit(creation));
            }
        }

        for (var result : results) {
            assertThat(json(result.get())).isEqualTo(spaces(ana).getLast());
        }
        assertThat(households()).isEqualTo(before + 1);
    }

    @ParameterizedTest
    @CsvSource({
        ", Ana, identity.household.name_missing",
        "'  ', Ana, identity.household.name_missing",
        "Home, , identity.household.display_name_missing",
        "LONG, Ana, identity.household.name_too_long",
        "Home, LONG, identity.household.display_name_too_long"
    })
    void bothNamesAreNeededAndHaveALimit(String name, String displayName, String code) {
        assertProblem(create(ana, longIfAsked(name), longIfAsked(displayName)), 400, code);

        assertThat(spaces(ana)).hasSize(1);
    }

    @Test
    void theOwnerCanChangeBothNames() {
        var household = json(create(ana, "Home", "Ana"));

        assertThat(ana.put(path(household, "/name"), Map.of("name", "Beach house")))
                .hasStatus(204);
        assertThat(ana.put(path(household, "/display-name"), Map.of("displayName", "Aninhas")))
                .hasStatus(204);

        var changed = spaces(ana).getLast();
        assertThat(changed.get("name").asString()).isEqualTo("Beach house");
        assertThat(changed.get("displayName").asString()).isEqualTo("Aninhas");
    }

    @Test
    void aMemberWhoIsNotTheOwnerCanOnlyChangeTheirOwnName() {
        var household = json(create(ana, "Home", "Ana"));
        join(bruno, household, "Bruno");

        assertProblem(bruno.put(path(household, "/name"), Map.of("name", "Mine")), 403, "identity.space.owner_only");
        assertProblem(create(bruno, "Mine", "Bruno"), 403, "identity.space.owner_only");
        assertThat(bruno.put(path(household, "/display-name"), Map.of("displayName", "Bru")))
                .hasStatus(204);

        assertThat(spaces(bruno).getLast().get("displayName").asString()).isEqualTo("Bru");
        assertThat(spaces(ana).getLast()).isEqualTo(household);
    }

    @Test
    void otherUsersCannotSeeOrChangeIt() {
        var household = json(create(ana, "Home", "Ana"));

        assertThat(spaces(bruno)).hasSize(1);
        for (var change : List.of("/name", "/display-name", "/default-currency")) {
            assertProblem(
                    bruno.put(path(household, change), Map.of("name", "x", "displayName", "x", "currency", "GBP")),
                    404,
                    "identity.space.not_found");
        }
        assertThat(spaces(ana).getLast()).isEqualTo(household);
    }

    @Test
    void aPersonalSpaceHasNoNamesToChange() {
        assertProblem(ana.put(ana.space("/name"), Map.of("name", "Mine")), 404, "identity.household.not_found");
        assertProblem(
                ana.put(ana.space("/display-name"), Map.of("displayName", "Ana")), 404, "identity.household.not_found");
    }

    @Test
    void namesAreNeverLogged(CapturedOutput output) {
        var household = json(create(ana, "Secret-house", "Secret-ana"));
        create(ana, "Secret-house", "Secret-ana".repeat(9));
        ana.put(path(household, "/name"), Map.of("name", "Secret-house".repeat(9)));
        bruno.put(path(household, "/name"), Map.of("name", "Secret-bruno"));

        assertThat(output).doesNotContain("Secret-");
    }

    private static MvcTestResult create(TestApi.Person person, String name, String displayName) {
        var body = new HashMap<String, Object>();
        body.put("name", name);
        body.put("displayName", displayName);
        return person.post("/api/households", body);
    }

    private static String longIfAsked(String name) {
        return "LONG".equals(name) ? "x".repeat(51) : name;
    }

    private static String path(JsonNode space, String path) {
        return "/api/spaces/" + space.get("id").asString() + path;
    }

    private static List<JsonNode> spaces(TestApi.Person person) {
        return json(person.get("/api/me")).get("spaces").valueStream().toList();
    }

    private void join(TestApi.Person person, JsonNode household, String displayName) {
        var user = UUID.fromString(json(person.get("/api/me")).get("id").asString());
        var space = UUID.fromString(household.get("id").asString());
        jdbc.sql("insert into membership (user_id, space_id, role) values (:user, :space, 'MEMBER')")
                .param("user", user)
                .param("space", space)
                .update();
        jdbc.sql("insert into household_member (user_id, space_id, display_name) values (:user, :space, :name)")
                .param("user", user)
                .param("space", space)
                .param("name", displayName)
                .update();
    }

    private long households() {
        return jdbc.sql("select count(*) from space where type = 'HOUSEHOLD'")
                .query(Long.class)
                .single();
    }
}
