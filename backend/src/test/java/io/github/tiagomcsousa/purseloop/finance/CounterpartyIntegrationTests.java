package io.github.tiagomcsousa.purseloop.finance;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;
import org.assertj.core.groups.Tuple;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

@IntegrationTest
class CounterpartyIntegrationTests {

    @Autowired
    TestApi api;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String groceries;
    private String health;

    @BeforeEach
    void signUp() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        groceries = ana.category("EXPENSE", "GROCERIES");
        health = ana.category("EXPENSE", "HEALTH");
    }

    @Test
    void knownCounterpartiesComeWithTheirLatestCategoryMostRecentFirst() {
        spend("Corner Shop", groceries, "2026-12-20");
        spend("Pharmacy", health, "2026-12-01");
        spend("Corner Shop", health, "2026-11-01");
        spend(null, groceries, "2026-12-10");

        assertThat(counterparties(ana))
                .containsExactly(tuple("EXPENSE", "Corner Shop", health), tuple("EXPENSE", "Pharmacy", health));
    }

    @Test
    void expensesAndIncomesAreKeptApart() {
        var gifts = ana.category("INCOME", "GIFTS");
        spend("Marta", groceries, "2026-12-01");
        add("INCOME", "Marta", gifts, "2026-12-01");

        assertThat(counterparties(ana))
                .containsExactlyInAnyOrder(tuple("EXPENSE", "Marta", groceries), tuple("INCOME", "Marta", gifts));
    }

    @Test
    void onlyTheMostRecentFiveHundredAreReturned() {
        for (int i = 0; i <= 500; i++) {
            spend("Shop " + i, groceries, "2026-12-01");
        }

        assertThat(counterparties(ana))
                .hasSize(500)
                .startsWith(tuple("EXPENSE", "Shop 500", groceries))
                .doesNotContain(tuple("EXPENSE", "Shop 0", groceries));
    }

    @Test
    void anotherUsersCounterpartiesCannotBeRead() {
        spend("Corner Shop", groceries, "2026-12-01");

        assertThat(counterparties(bruno)).isEmpty();
        assertProblem(bruno.get(ana.space("/counterparties")), 404, "identity.space.not_found");
    }

    private void spend(String counterparty, String categoryId, String date) {
        add("EXPENSE", counterparty, categoryId, date);
    }

    private void add(String kind, String counterparty, String categoryId, String date) {
        var entry = new HashMap<String, Object>();
        entry.put("kind", kind);
        entry.put("amount", "1");
        entry.put("currency", "EUR");
        entry.put("date", date);
        entry.put("categoryId", categoryId);
        entry.put("counterparty", counterparty);
        entry.put("saveId", UUID.randomUUID());
        assertThat(ana.post(ana.space("/entries"), entry)).hasStatus(201);
    }

    private static List<Tuple> counterparties(TestApi.Person person) {
        return json(person.get(person.space("/counterparties")))
                .valueStream()
                .map(known -> tuple(
                        known.get("kind").asString(),
                        known.get("name").asString(),
                        known.get("categoryId").asString()))
                .toList();
    }
}
