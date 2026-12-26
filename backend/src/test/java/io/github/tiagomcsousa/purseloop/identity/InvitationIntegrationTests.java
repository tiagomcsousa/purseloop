package io.github.tiagomcsousa.purseloop.identity;

import static io.github.tiagomcsousa.purseloop.TestApi.assertProblem;
import static io.github.tiagomcsousa.purseloop.TestApi.json;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import io.github.tiagomcsousa.purseloop.IntegrationTest;
import io.github.tiagomcsousa.purseloop.TestApi;
import java.time.Duration;
import java.time.Instant;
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
import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;

@IntegrationTest
@ExtendWith(OutputCaptureExtension.class)
class InvitationIntegrationTests {

    @Autowired
    TestApi api;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    LoggingSystem logging;

    private TestApi.Person ana;
    private TestApi.Person bruno;
    private String household;

    @BeforeEach
    void anaHasAHousehold() {
        ana = api.signUp("ana");
        bruno = api.signUp("bruno");
        household = createHousehold(ana, "Home", "Ana");
    }

    @Test
    void anInvitedPersonSeesTheHouseholdAndJoinsIt() {
        var secret = invite(ana, household);

        assertThat(json(preview(bruno, secret)).get("householdName").asString()).isEqualTo("Home");
        assertThat(json(bruno.get("/api/me")).get("spaces")).hasSize(1);

        var joined = json(join(bruno, secret, " Bruno "));
        assertThat(joined.get("id").asString()).isEqualTo(household);
        assertThat(joined.get("role").asString()).isEqualTo("MEMBER");
        assertThat(joined.get("displayName").asString()).isEqualTo("Bruno");
        assertThat(json(bruno.get("/api/me")).get("spaces").get(1)).isEqualTo(joined);
    }

    @Test
    void theSecretIsLongAndNeverShownAgain() {
        var created = create(ana, household);

        assertThat(created.get("secret").asString()).matches("[A-Za-z0-9_-]{43}");
        assertThat(open(ana)).singleElement().satisfies(invitation -> {
            assertThat(invitation.get("id")).isEqualTo(created.get("id"));
            assertThat(invitation.has("secret")).isFalse();
        });
    }

    @Test
    void itExpiresAfterSevenDays() {
        var created = create(ana, household);

        var validity = Duration.between(
                Instant.parse(created.get("createdAt").asString()),
                Instant.parse(created.get("expiresAt").asString()));
        assertThat(validity).isEqualTo(Duration.ofDays(7));
    }

    @Test
    void aUsedInvitationWorksForNobodyElse() {
        var secret = invite(ana, household);
        json(join(bruno, secret, "Bruno"));
        var carla = api.signUp("carla");

        assertProblem(preview(carla, secret), 410, "identity.invitation.used");
        assertProblem(join(carla, secret, "Carla"), 410, "identity.invitation.used");
        assertThat(names(ana)).containsExactly("Ana", "Bruno");
        assertThat(open(ana)).isEmpty();
    }

    @Test
    void aCancelledInvitationNoLongerWorks() {
        var created = create(ana, household);
        var secret = created.get("secret").asString();

        assertThat(cancel(ana, created)).hasStatus(204);
        assertThat(cancel(ana, created)).hasStatus(204);

        assertThat(open(ana)).isEmpty();
        assertProblem(preview(bruno, secret), 410, "identity.invitation.cancelled");
        assertProblem(join(bruno, secret, "Bruno"), 410, "identity.invitation.cancelled");
    }

    @Test
    void aUsedInvitationCannotBeCancelled() {
        var created = create(ana, household);
        json(join(bruno, created.get("secret").asString(), "Bruno"));

        assertProblem(cancel(ana, created), 410, "identity.invitation.used");
    }

    @Test
    void anExpiredInvitationNoLongerWorks() {
        var created = create(ana, household);
        var secret = created.get("secret").asString();
        jdbc.sql("update household_invitation set expires_at = now() - interval '1 second' where id = :id")
                .param("id", UUID.fromString(created.get("id").asString()))
                .update();

        assertThat(open(ana)).isEmpty();
        assertProblem(preview(bruno, secret), 410, "identity.invitation.expired");
        assertProblem(join(bruno, secret, "Bruno"), 410, "identity.invitation.expired");
    }

    @Test
    void anUnknownInvitationIsNotFound() {
        assertProblem(preview(bruno, "unknown"), 404, "identity.invitation.not_found");
        assertProblem(join(bruno, "unknown", "Bruno"), 404, "identity.invitation.not_found");
        assertProblem(bruno.post("/api/invitations/preview", Map.of()), 404, "identity.invitation.not_found");
    }

    @Test
    void joiningNeedsADisplayName() {
        var secret = invite(ana, household);

        assertProblem(join(bruno, secret, " "), 400, "identity.household.display_name_missing");

        assertThat(open(ana)).hasSize(1);
    }

    @Test
    void someoneInAnotherHouseholdCannotJoin() {
        createHousehold(bruno, "Flat", "Bruno");
        var secret = invite(ana, household);

        assertProblem(preview(bruno, secret), 409, "identity.invitation.other_household");
        assertProblem(join(bruno, secret, "Bruno"), 409, "identity.invitation.other_household");

        assertThat(open(ana)).hasSize(1);
    }

    @Test
    void aMemberIsToldSoAndTheInvitationStaysUnused() {
        var secret = invite(ana, household);

        assertProblem(preview(ana, secret), 409, "identity.invitation.already_member");
        assertThat(json(join(ana, secret, "Ana")).get("role").asString()).isEqualTo("OWNER");

        assertThat(open(ana)).hasSize(1);
        json(join(bruno, secret, "Bruno"));
    }

    @Test
    void joiningAgainAfterALostResponseSucceeds() {
        var secret = invite(ana, household);
        json(join(bruno, secret, "Bruno"));

        assertThat(json(join(bruno, secret, "Bru")).get("displayName").asString())
                .isEqualTo("Bru");
        assertThat(names(ana)).containsExactly("Ana", "Bru");
    }

    @Test
    void onlyOneOfTwoPeopleCanUseTheSameLinkAtOnce() throws Exception {
        var carla = api.signUp("carla");
        var secret = invite(ana, household);

        var results = atOnce(() -> join(bruno, secret, "Bruno"), () -> join(carla, secret, "Carla"));

        assertThat(results)
                .extracting(result -> result.getResponse().getStatus())
                .containsExactlyInAnyOrder(200, 410);
        assertThat(names(ana)).hasSize(2);
    }

    @Test
    void onePersonUsingTwoLinksAtOnceEndsUpInOneHousehold() throws Exception {
        var carla = api.signUp("carla");
        var flat = createHousehold(carla, "Flat", "Carla");
        var toHome = invite(ana, household);
        var toFlat = invite(carla, flat);

        var results = atOnce(() -> join(bruno, toHome, "Bruno"), () -> join(bruno, toFlat, "Bruno"));

        assertThat(results)
                .extracting(result -> result.getResponse().getStatus())
                .containsExactlyInAnyOrder(200, 409);
        assertThat(json(bruno.get("/api/me")).get("spaces")).hasSize(2);
        assertThat(json(ana.get(invitations(household))).size()
                        + json(carla.get(invitations(flat))).size())
                .isEqualTo(1);
    }

    @Test
    void everyMemberSeesWhoIsInTheHouseholdAndWhoOwnsIt() {
        json(join(bruno, invite(ana, household), "Bruno"));

        var members = json(bruno.get(members(household)));

        assertThat(members.valueStream())
                .extracting(
                        member -> member.get("displayName").asString(),
                        member -> member.get("role").asString())
                .containsExactly(tuple("Ana", "OWNER"), tuple("Bruno", "MEMBER"));
        assertThat(members.get(1).get("userId"))
                .isEqualTo(json(bruno.get("/api/me")).get("id"));
        assertThat(json(ana.get(members(household)))).isEqualTo(members);
    }

    @Test
    void onlyTheOwnerCanCreateSeeAndCancelInvitations() {
        json(join(bruno, invite(ana, household), "Bruno"));
        var created = create(ana, household);

        assertProblem(bruno.post(invitations(household), Map.of()), 403, "identity.space.owner_only");
        assertProblem(bruno.get(invitations(household)), 403, "identity.space.owner_only");
        assertProblem(cancel(bruno, created), 403, "identity.space.owner_only");
        assertThat(open(ana)).hasSize(1);
    }

    @Test
    void otherUsersSeeNothingOfTheHousehold() {
        var created = create(ana, household);

        assertProblem(bruno.get(members(household)), 404, "identity.space.not_found");
        assertProblem(bruno.get(invitations(household)), 404, "identity.space.not_found");
        assertProblem(bruno.post(invitations(household), Map.of()), 404, "identity.space.not_found");
        assertProblem(cancel(bruno, created), 404, "identity.space.not_found");
    }

    @Test
    void anInvitationOfAnotherHouseholdCannotBeCancelled() {
        var created = create(ana, household);
        var flat = createHousehold(bruno, "Flat", "Bruno");

        assertProblem(
                bruno.delete(invitations(flat) + "/" + created.get("id").asString()),
                404,
                "identity.invitation.not_found");
        assertThat(open(ana)).hasSize(1);
    }

    @Test
    void aPersonalSpaceHasNoInvitationsOrMembers() {
        assertProblem(ana.post(ana.space("/invitations"), Map.of()), 404, "identity.household.not_found");
        assertProblem(ana.get(ana.space("/invitations")), 404, "identity.household.not_found");
        assertProblem(ana.get(ana.space("/members")), 404, "identity.household.not_found");
    }

    @Test
    void onlyAHashIsStoredAndNothingPrivateIsLogged(CapturedOutput output) {
        var secret = invite(ana, household);
        preview(bruno, secret);
        join(bruno, secret, "Secret-bruno");
        join(api.signUp("carla"), secret, "Secret-carla");
        ana.get(members(household));

        assertThat(jdbc.sql("select i::text from household_invitation i")
                        .query(String.class)
                        .list())
                .isNotEmpty()
                .noneMatch(row -> row.contains(secret));
        assertThat(output).doesNotContain(secret, "Secret-");
    }

    @Test
    void theSecretIsHiddenEvenWhenRequestsAreLogged(CapturedOutput output) {
        logging.setLogLevel("org.springframework.web", LogLevel.TRACE);
        try {
            var secret = invite(ana, household);
            preview(bruno, secret);
            join(bruno, secret, "Bruno");

            assertThat(output).contains("JoinRequest").doesNotContain(secret);
        } finally {
            logging.setLogLevel("org.springframework.web", null);
        }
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

    private List<JsonNode> open(TestApi.Person owner) {
        return json(owner.get(invitations(household))).valueStream().toList();
    }

    private List<String> names(TestApi.Person member) {
        return json(member.get(members(household)))
                .valueStream()
                .map(each -> each.get("displayName").asString())
                .toList();
    }

    private MvcTestResult cancel(TestApi.Person person, JsonNode invitation) {
        return person.delete(invitations(household) + "/" + invitation.get("id").asString());
    }

    private static String members(String household) {
        return "/api/spaces/" + household + "/members";
    }

    private static String createHousehold(TestApi.Person owner, String name, String displayName) {
        return json(owner.post("/api/households", Map.of("name", name, "displayName", displayName)))
                .get("id")
                .asString();
    }

    private static String invite(TestApi.Person owner, String household) {
        return create(owner, household).get("secret").asString();
    }

    private static JsonNode create(TestApi.Person owner, String household) {
        return json(owner.post(invitations(household), Map.of()));
    }

    private static MvcTestResult preview(TestApi.Person person, String secret) {
        return person.post("/api/invitations/preview", Map.of("secret", secret));
    }

    private static MvcTestResult join(TestApi.Person person, String secret, String displayName) {
        return person.post("/api/invitations/join", Map.of("secret", secret, "displayName", displayName));
    }

    private static String invitations(String household) {
        return "/api/spaces/" + household + "/invitations";
    }
}
