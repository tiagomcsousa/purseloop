package io.github.tiagomcsousa.purseloop.identity;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class SpaceSettingsIntegrationTests {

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
    void aSpaceStartsWithEuros() {
        assertThat(defaultCurrency(ana)).isEqualTo("EUR");
    }

    @Test
    void aSpaceFromBeforeTheSettingExistedUsesEuros() {
        jdbc.sql("update space set default_currency = null where id = :id")
                .param("id", UUID.fromString(ana.spaceId()))
                .update();

        assertThat(defaultCurrency(ana)).isEqualTo("EUR");
    }

    @Test
    void theOwnerCanChangeTheDefaultCurrency() {
        assertThat(change(ana, ana, "GBP")).hasStatus(204);

        assertThat(defaultCurrency(ana)).isEqualTo("GBP");
        assertThat(defaultCurrency(bruno)).isEqualTo("EUR");
    }

    @Test
    void existingEntriesKeepTheirCurrency() {
        var entry = Map.of(
                "kind", "EXPENSE",
                "amount", "5",
                "currency", "EUR",
                "date", "2026-12-10",
                "categoryId", ana.category("EXPENSE", "GROCERIES"),
                "saveId", UUID.randomUUID());
        var added = json(ana.post(ana.space("/entries"), entry));

        change(ana, ana, "GBP");

        assertThat(json(ana.get(ana.space("/entries?period=2026-12"))).get("entries"))
                .containsExactly(added);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "ABC", "eur", "XXX"})
    void anUnknownCurrencyIsRejected(String currency) {
        assertProblem(change(ana, ana, currency), 400, "money.currency.unknown");
        assertThat(defaultCurrency(ana)).isEqualTo("EUR");
    }

    @Test
    void aMemberWhoIsNotTheOwnerCannotChangeIt() {
        jdbc.sql("insert into membership (user_id, space_id, role) values (:user, :space, 'MEMBER')")
                .param("user", UUID.fromString(me(bruno).get("id").asString()))
                .param("space", UUID.fromString(ana.spaceId()))
                .update();

        assertProblem(change(bruno, ana, "GBP"), 403, "identity.space.owner_only");
        assertThat(defaultCurrency(ana)).isEqualTo("EUR");
    }

    @Test
    void anotherUsersSpaceCannotBeChanged() {
        assertProblem(change(bruno, ana, "GBP"), 404, "identity.space.not_found");
        assertThat(defaultCurrency(ana)).isEqualTo("EUR");
    }

    private static MvcTestResult change(TestApi.Person person, TestApi.Person owner, String currency) {
        var body = new HashMap<String, Object>();
        body.put("currency", currency);
        return person.put(owner.space("/default-currency"), body);
    }

    private static JsonNode me(TestApi.Person person) {
        return json(person.get("/api/me"));
    }

    private static String defaultCurrency(TestApi.Person person) {
        return me(person).get("spaces").get(0).get("defaultCurrency").asString();
    }
}
