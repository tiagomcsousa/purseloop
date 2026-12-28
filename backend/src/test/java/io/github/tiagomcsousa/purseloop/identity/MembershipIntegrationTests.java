package io.github.tiagomcsousa.purseloop.identity;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
import javax.sql.DataSource;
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
class MembershipIntegrationTests {

    @Autowired
    TestApi api;

    @Autowired
    DataSource dataSource;

    @Autowired
    JdbcClient jdbc;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private TestApi.Person carla;
    private String household;

    @BeforeEach
    void anaOwnsAHouseholdWithBrunoAndCarla() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        carla = api.signUp("carla");
        household = createHousehold(ana, "Home", "Ana");
        join(ana, household, bruno, "Bruno");
        join(ana, household, carla, "Carla");
    }

    @Test
    void aMemberLeavesAndCanNoLongerOpenTheHousehold() {
        assertThat(leave(bruno)).hasStatus(204);

        assertThat(names(ana)).containsExactly("Ana", "Carla");
        assertThat(spaces(bruno)).hasSize(1);
        assertNoAccess(bruno);
    }

    @Test
    void leavingAgainFindsNoHousehold() {
        leave(bruno);

        assertProblem(leave(bruno), 404, "identity.space.not_found");
    }

    @Test
    void theOwnerRemovesAMember() {
        assertThat(remove(ana, bruno)).hasStatus(204);

        assertThat(names(carla)).containsExactly("Ana", "Carla");
        assertNoAccess(bruno);
        assertProblem(remove(ana, bruno), 404, "identity.household.member_not_found");
    }

    @Test
    void onlyTheOwnerRemovesOthersAndChangesTheOwner() {
        var stranger = api.signUp("stranger");
        for (var other : List.of(ana, carla, stranger)) {
            assertProblem(remove(bruno, other), 403, "identity.space.owner_only");
        }
        assertProblem(makeOwner(bruno, bruno), 403, "identity.space.owner_only");
        assertProblem(makeOwner(bruno, carla), 403, "identity.space.owner_only");
        assertProblem(remove(stranger, bruno), 404, "identity.space.not_found");
        assertProblem(remove(stranger, stranger), 404, "identity.space.not_found");
        assertProblem(makeOwner(stranger, stranger), 404, "identity.space.not_found");

        assertThat(names(ana)).containsExactly("Ana", "Bruno", "Carla");
        assertThat(owners()).containsExactly(ana.id());
    }

    @Test
    void theOwnerMakesAnotherMemberTheOwnerAndThenLeaves() {
        assertProblem(leave(ana), 400, "identity.household.owner_cannot_leave");

        assertThat(makeOwner(ana, bruno)).hasStatus(204);
        assertThat(owners()).containsExactly(bruno.id());
        assertProblem(makeOwner(ana, ana), 403, "identity.space.owner_only");
        assertProblem(remove(ana, carla), 403, "identity.space.owner_only");

        assertThat(leave(ana)).hasStatus(204);
        assertThat(names(bruno)).containsExactly("Bruno", "Carla");
        assertThat(bruno.put(space("/name"), Map.of("name", "Flat"))).hasStatus(204);
    }

    @Test
    void theOwnerCanOnlyBeSomeoneInTheHousehold() {
        leave(bruno);

        assertProblem(makeOwner(ana, bruno), 404, "identity.household.member_not_found");
        assertProblem(makeOwner(ana, api.signUp("stranger")), 404, "identity.household.member_not_found");
        assertProblem(ana.put(space("/owner"), Map.of()), 400, "identity.household.owner_missing");
        assertThat(makeOwner(ana, ana)).hasStatus(204);
        assertThat(owners()).containsExactly(ana.id());
    }

    @Test
    void theLastMemberMustSayThatTheHouseholdCloses() {
        leave(bruno);
        remove(ana, carla);

        assertProblem(leave(ana), 400, "identity.household.last_member");
        assertThat(names(ana)).containsExactly("Ana");

        assertThat(close(ana)).hasStatus(204);
        assertThat(spaces(ana)).hasSize(1);
        assertNoAccess(ana);
        assertProblem(close(ana), 404, "identity.space.not_found");
    }

    @Test
    void aHouseholdWithOtherMembersNeverCloses() {
        assertProblem(close(ana), 400, "identity.household.owner_cannot_leave");
        assertThat(close(bruno)).hasStatus(204);
        assertThat(names(ana)).containsExactly("Ana", "Carla");
    }

    @Test
    void nobodyGetsBackIntoAClosedHousehold() {
        var used = invite(ana, household);
        assertThat(joinWith(api.signUp("dora"), used, "Dora")).hasStatusOk();
        assertThat(makeOwner(ana, bruno)).hasStatus(204);
        leave(ana);
        for (var member : json(bruno.get(space("/members")))) {
            var id = member.get("userId").asString();
            if (!id.equals(bruno.id())) {
                assertThat(bruno.delete(space("/members/" + id))).hasStatus(204);
            }
        }
        var unused = invite(bruno, household);
        assertThat(close(bruno)).hasStatus(204);

        for (var secret : List.of(used, unused)) {
            for (var person : List.of(ana, bruno, api.signUp("stranger"))) {
                assertProblem(joinWith(person, secret, "x"), 404, "identity.invitation.not_found");
                assertProblem(
                        person.post("/api/invitations/preview", Map.of("secret", secret)),
                        404,
                        "identity.invitation.not_found");
            }
        }
        assertThat(rowsOfHousehold("household_invitation")).isZero();
        assertThat(rowsOfHousehold("former_member")).isZero();
        assertNoAccess(ana);
        assertNoAccess(bruno);
    }

    @Test
    void whoeverClosedAHouseholdCanCreateOrJoinAnother() {
        leave(bruno);
        leave(carla);
        close(ana);

        var flat = createHousehold(ana, "Flat", "Ana F.");
        assertThat(flat).isNotEqualTo(household);
        assertThat(json(ana.get("/api/spaces/" + flat + "/members"))).hasSize(1);
        assertThat(ana.delete("/api/spaces/" + flat + "/members/" + ana.id() + "?closeHousehold=true"))
                .hasStatus(204);

        join(bruno, createHousehold(bruno, "House", "Bruno"), ana, "Ana H.");
        assertThat(spaces(ana)).hasSize(2);
        assertNoAccess(ana);
    }

    @Test
    void someoneJoinsOrTheHouseholdClosesButNeverBoth() throws Exception {
        leave(bruno);
        leave(carla);
        for (int i = 0; i < 20; i++) {
            var secret = invite(ana, household);

            var results = atOnce(() -> joinWith(bruno, secret, "Bruno"), () -> close(ana));

            if (results.get(0).getResponse().getStatus() == 200) {
                assertProblem(results.get(1), 400, "identity.household.owner_cannot_leave");
                assertThat(names(ana)).containsExactly("Ana", "Bruno");
                leave(bruno);
            } else {
                assertProblem(results.get(0), 404, "identity.invitation.not_found");
                assertThat(results.get(1)).hasStatus(204);
                assertThat(spaces(bruno)).hasSize(1);
                household = createHousehold(ana, "Home", "Ana");
            }
        }
    }

    @Test
    void aPersonalSpaceHasNobodyToRemoveAndNoOwnerToChange() {
        assertProblem(ana.delete(ana.space("/members/" + ana.id())), 404, "identity.household.not_found");
        assertProblem(ana.put(ana.space("/owner"), Map.of("userId", ana.id())), 404, "identity.household.not_found");
        assertProblem(ana.get(ana.space("/former-members")), 404, "identity.household.not_found");
    }

    @Test
    void theNameOfAFormerMemberStaysVisibleToTheMembersOnly() {
        assertThat(former(ana)).isEmpty();
        leave(bruno);

        assertThat(former(ana)).containsExactly(bruno.id() + " Bruno");
        assertThat(former(carla)).containsExactly(bruno.id() + " Bruno");
        for (var person : List.of(bruno, api.signUp("stranger"))) {
            assertProblem(person.get(space("/former-members")), 404, "identity.space.not_found");
        }
    }

    @Test
    void someoneWhoJoinsAgainIsAMemberAndNotAFormerOne() {
        remove(ana, bruno);
        join(ana, household, bruno, "Bru");

        assertThat(names(bruno)).containsExactly("Ana", "Carla", "Bru");
        assertThat(former(ana)).isEmpty();

        leave(bruno);
        assertThat(former(ana)).containsExactly(bruno.id() + " Bru");
    }

    @Test
    void aFormerMemberCanJoinOrCreateAnotherHousehold() {
        leave(bruno);
        leave(carla);
        var flat = createHousehold(carla, "Flat", "Carla F.");

        join(carla, flat, bruno, "Bruno F.");

        assertThat(json(bruno.get("/api/spaces/" + flat + "/members"))).hasSize(2);
        assertThat(former(ana)).containsExactlyInAnyOrder(bruno.id() + " Bruno", carla.id() + " Carla");
        assertNoAccess(bruno);
    }

    @Test
    void anOldInvitationDoesNotLetAFormerMemberBackIn() {
        var used = invite(ana, household);
        assertThat(joinWith(api.signUp("dora"), used, "Dora")).hasStatusOk();
        var unused = invite(ana, household);
        leave(bruno);
        assertProblem(joinWith(bruno, unused, "Bruno"), 410, "identity.invitation.cancelled");
        assertProblem(joinWith(bruno, used, "Bruno"), 410, "identity.invitation.used");

        var next = invite(ana, household);
        remove(ana, carla);
        assertProblem(joinWith(carla, next, "Carla"), 410, "identity.invitation.cancelled");
        assertThat(open(ana)).isEmpty();
    }

    @Test
    void invitationsStayOpenWhenNobodyLeaves() {
        var secret = invite(ana, household);

        assertProblem(leave(ana), 400, "identity.household.owner_cannot_leave");
        makeOwner(ana, bruno);

        assertThat(open(bruno)).hasSize(1);
        assertThat(joinWith(api.signUp("eva"), secret, "Eva")).hasStatusOk();
    }

    @Test
    void aLinkCannotSlipPastADeparture() throws Exception {
        var invitation = inviteWhile(() -> {
            assertThat(makeOwner(ana, bruno)).hasStatus(204);
            assertThat(leave(ana)).hasStatus(204);
        });

        assertProblem(invitation, 404, "identity.space.not_found");
        assertThat(open(bruno)).isEmpty();
    }

    @Test
    void aLinkCannotSlipPastAChangeOfOwner() throws Exception {
        var invitation = inviteWhile(() -> assertThat(makeOwner(ana, bruno)).hasStatus(204));

        assertProblem(invitation, 403, "identity.space.owner_only");
        assertThat(open(bruno)).isEmpty();
    }

    /** The lock pauses the new link after it has read who the owner is. By chance, this hardly ever happens. */
    private MvcTestResult inviteWhile(Runnable change) throws Exception {
        try (var executor = Executors.newSingleThreadExecutor();
                var lock = dataSource.getConnection()) {
            lock.setAutoCommit(false);
            lock.createStatement().execute("LOCK TABLE household_invitation IN EXCLUSIVE MODE");
            var invitation = executor.submit(() -> ana.post(space("/invitations"), Map.of()));
            awaitWaitingInvitation();
            change.run();
            lock.commit();
            return invitation.get();
        }
    }

    @Test
    void someoneJoinsOrTheirLinkIsCancelledWhenAnotherLeavesAtTheSameTime() throws Exception {
        for (int i = 0; i < 20; i++) {
            var dora = api.signUp("dora");
            var secret = invite(ana, household);

            var results = atOnce(() -> joinWith(dora, secret, "Dora"), () -> leave(bruno));

            assertThat(results.get(1)).hasStatus(204);
            if (results.get(0).getResponse().getStatus() == 200) {
                assertThat(names(ana)).contains("Dora");
                remove(ana, dora);
            } else {
                assertProblem(results.get(0), 410, "identity.invitation.cancelled");
                assertThat(names(ana)).doesNotContain("Dora");
            }
            join(ana, household, bruno, "Bruno");
        }
    }

    @Test
    void thereIsOneOwnerAlsoAfterTwoChangesAtOnce() throws Exception {
        for (int i = 0; i < 20; i++) {
            var results = atOnce(() -> makeOwner(ana, bruno), () -> makeOwner(ana, carla));

            assertThat(statuses(results)).containsExactlyInAnyOrder(204, 403);
            assertThat(owners()).hasSize(1);
            assertThat(makeOwner(owners().getFirst().equals(bruno.id()) ? bruno : carla, ana))
                    .hasStatus(204);
        }
    }

    @Test
    void theNewOwnerIsNeverSomeoneWhoLeavesAtTheSameTime() throws Exception {
        for (int i = 0; i < 20; i++) {
            var results = atOnce(() -> makeOwner(ana, bruno), () -> leave(bruno));

            assertThat(owners()).hasSize(1);
            if (results.get(0).getResponse().getStatus() == 204) {
                assertProblem(results.get(1), 400, "identity.household.owner_cannot_leave");
                assertThat(makeOwner(bruno, ana)).hasStatus(204);
            } else {
                assertProblem(results.get(0), 404, "identity.household.member_not_found");
                assertThat(results.get(1)).hasStatus(204);
                join(ana, household, bruno, "Bruno");
            }
        }
    }

    @Test
    void someoneLeavingAndBeingRemovedAtOnceIsAFormerMemberOnce() throws Exception {
        for (int i = 0; i < 20; i++) {
            var results = atOnce(() -> leave(bruno), () -> remove(ana, bruno));

            assertThat(statuses(results)).containsExactlyInAnyOrder(204, 404);
            assertThat(former(ana)).hasSize(1);
            join(ana, household, bruno, "Bruno");
        }
    }

    @Test
    void namesAreNeverLogged(CapturedOutput output) {
        var dora = api.signUp("dora");
        join(ana, household, dora, "Secret-dora");
        leave(dora);
        assertThat(former(ana)).containsExactly(dora.id() + " Secret-dora");
        join(ana, household, dora, "Secret-dora");
        remove(ana, dora);
        remove(ana, dora);

        assertThat(output).doesNotContain("Secret-");
    }

    private void assertNoAccess(TestApi.Person person) {
        for (var path : List.of("/members", "/former-members", "/entries", "/positions", "/usual-split")) {
            assertProblem(person.get(space(path)), 404, "identity.space.not_found");
        }
        assertProblem(leave(person), 404, "identity.space.not_found");
        assertProblem(makeOwner(person, person), 404, "identity.space.not_found");
        assertProblem(person.put(space("/display-name"), Map.of("displayName", "x")), 404, "identity.space.not_found");
    }

    private static List<Integer> statuses(List<MvcTestResult> results) {
        return results.stream().map(result -> result.getResponse().getStatus()).toList();
    }

    private static List<MvcTestResult> atOnce(Callable<MvcTestResult> first, Callable<MvcTestResult> second)
            throws Exception {
        var start = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var results = Stream.of(first, second)
                    .map(call -> executor.submit(() -> {
                        start.await();
                        return call.call();
                    }))
                    .toList();
            return List.of(results.get(0).get(), results.get(1).get());
        }
    }

    private MvcTestResult leave(TestApi.Person person) {
        return remove(person, person);
    }

    private MvcTestResult close(TestApi.Person person) {
        return person.delete(space("/members/" + person.id() + "?closeHousehold=true"));
    }

    private int rowsOfHousehold(String table) {
        return jdbc.sql("select count(*) from " + table + " where space_id = :spaceId")
                .param("spaceId", UUID.fromString(household))
                .query(Integer.class)
                .single();
    }

    private MvcTestResult remove(TestApi.Person by, TestApi.Person person) {
        return by.delete(space("/members/" + person.id()));
    }

    private MvcTestResult makeOwner(TestApi.Person by, TestApi.Person person) {
        return by.put(space("/owner"), Map.of("userId", UUID.fromString(person.id())));
    }

    private List<String> names(TestApi.Person member) {
        return json(member.get(space("/members")))
                .valueStream()
                .map(each -> each.get("displayName").asString())
                .toList();
    }

    /** Whoever is a member when this is called can see them. */
    private List<String> owners() {
        var member = Stream.of(ana, carla)
                .filter(person -> spaces(person).size() == 2)
                .findFirst()
                .orElseThrow();
        return json(member.get(space("/members")))
                .valueStream()
                .filter(each -> each.get("role").asString().equals("OWNER"))
                .map(each -> each.get("userId").asString())
                .toList();
    }

    private List<String> former(TestApi.Person member) {
        return json(member.get(space("/former-members")))
                .valueStream()
                .map(each -> each.get("userId").asString() + " "
                        + each.get("displayName").asString())
                .toList();
    }

    private void awaitWaitingInvitation() {
        await().until(() -> jdbc.sql("""
                        select count(*) from pg_locks
                        where relation = 'household_invitation'::regclass and not granted
                        """).query(Integer.class).single() == 1);
    }

    private List<JsonNode> open(TestApi.Person owner) {
        return json(owner.get(space("/invitations"))).valueStream().toList();
    }

    private static List<JsonNode> spaces(TestApi.Person person) {
        return json(person.get("/api/me")).get("spaces").valueStream().toList();
    }

    private static String createHousehold(TestApi.Person owner, String name, String displayName) {
        return json(owner.post("/api/households", Map.of("name", name, "displayName", displayName)))
                .get("id")
                .asString();
    }

    private static String invite(TestApi.Person owner, String household) {
        return json(owner.post("/api/spaces/" + household + "/invitations", Map.of()))
                .get("secret")
                .asString();
    }

    private static MvcTestResult joinWith(TestApi.Person person, String secret, String displayName) {
        return person.post("/api/invitations/join", Map.of("secret", secret, "displayName", displayName));
    }

    private static void join(TestApi.Person owner, String household, TestApi.Person person, String displayName) {
        assertThat(joinWith(person, invite(owner, household), displayName)).hasStatusOk();
    }

    private String space(String path) {
        return "/api/spaces/" + household + path;
    }
}
