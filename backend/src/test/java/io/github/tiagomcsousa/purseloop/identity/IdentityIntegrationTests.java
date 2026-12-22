package io.github.tiagomcsousa.purseloop.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.nimbusds.jwt.JWTClaimsSet;
import io.github.tiagomcsousa.purseloop.TestcontainersConfiguration;
import io.github.tiagomcsousa.purseloop.identity.internal.application.UserAccountService;
import io.github.tiagomcsousa.purseloop.identity.internal.domain.SignInIdentity;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import({
    TestcontainersConfiguration.class,
    TestIssuerConfiguration.class,
    IdentityIntegrationTests.CurrentUserController.class
})
class IdentityIntegrationTests {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    TestIssuer issuer;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    UserAccountService userAccountService;

    private final String ana = "ana-" + UUID.randomUUID();
    private final String bruno = "bruno-" + UUID.randomUUID();

    @Test
    void firstCallCreatesTheUserTheirPersonalSpaceAndAnOwnerMembership() throws Exception {
        var me = me(ana);

        assertThat(UUID.fromString(me.get("id").asString()).version()).isEqualTo(7);
        assertThat(me.get("spaces")).hasSize(1);
        assertThat(me.get("spaces").get(0).get("type").asString()).isEqualTo("PERSONAL");
        assertThat(me.get("spaces").get(0).get("role").asString()).isEqualTo("OWNER");
        assertThat(me.propertyNames()).containsExactlyInAnyOrder("id", "spaces");
    }

    @Test
    void laterCallsReturnTheSameUserAndSpace() throws Exception {
        assertThat(me(ana)).isEqualTo(me(ana));
    }

    @Test
    void parallelFirstCallsCreateOneUserAndOneSpace() throws Exception {
        int calls = 8;
        long spacesBefore = count("space");
        long usersBefore = count("app_user");
        var start = new CyclicBarrier(calls);
        var results = new ArrayList<Future<JsonNode>>();
        try (var executor = Executors.newFixedThreadPool(calls)) {
            Callable<JsonNode> firstCall = () -> {
                start.await();
                return me(ana);
            };
            for (int i = 0; i < calls; i++) {
                results.add(executor.submit(firstCall));
            }
        }

        var profiles = new ArrayList<JsonNode>();
        for (var result : results) {
            profiles.add(result.get());
        }
        assertThat(profiles).hasSize(calls).containsOnly(profiles.getFirst());
        assertThat(count("app_user")).isEqualTo(usersBefore + 1);
        assertThat(count("space")).isEqualTo(spacesBefore + 1);
    }

    @Test
    void usersNeverSeeEachOthersSpaces() throws Exception {
        var anaSpace = spaceId(me(ana));
        var brunoSpace = spaceId(me(bruno));

        assertThat(anaSpace).isNotEqualTo(brunoSpace);
        assertThat(currentUserSpaces(ana)).containsExactly(anaSpace);
        assertThat(currentUserSpaces(bruno)).containsExactly(brunoSpace);
    }

    @Test
    void sameSubjectFromAnotherIssuerIsAnotherUser() throws Exception {
        var fromAnotherIssuer =
                userAccountService.signIn(new SignInIdentity("https://another-issuer.example.test", ana));

        assertThat(me(ana).get("id").asString())
                .isNotEqualTo(fromAnotherIssuer.userId().toString());
    }

    @Test
    void otherEndpointsRejectAUserWhoDoesNotExistYet() {
        var response = get("/test/current-user", issuer.accessToken(ana));

        assertThat(response).hasStatus(403);
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("identity.user.not_provisioned");
        assertThat(count("sign_in_identity", ana)).isZero();
    }

    @Test
    void missingTokenIsRejected() {
        assertUnauthenticated(mvc.get().uri("/api/me").exchange());
    }

    static Stream<Arguments> brokenClaims() {
        return Stream.of(
                broken("wrong issuer", claims -> claims.issuer("http://localhost/other")),
                broken(
                        "expired",
                        claims -> claims.expirationTime(Date.from(Instant.now().minusSeconds(120)))),
                broken("wrong client", claims -> claims.claim("client_id", "another-client")),
                broken("no client, like an ID token", claims -> claims.claim("client_id", null)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("brokenClaims")
    void invalidTokensAreRejected(String reason, Consumer<JWTClaimsSet.Builder> change) {
        assertUnauthenticated(get("/api/me", issuer.accessToken(ana, change)));
        assertThat(count("sign_in_identity", ana)).isZero();
    }

    @Test
    void tokensSignedByAnotherKeyAreRejected() {
        assertUnauthenticated(get("/api/me", issuer.accessTokenSignedByAnotherKey(ana)));
    }

    private static Arguments broken(String reason, Consumer<JWTClaimsSet.Builder> change) {
        return Arguments.of(reason, change);
    }

    private static void assertUnauthenticated(MvcTestResult response) {
        assertThat(response).hasStatus(401).containsHeader("WWW-Authenticate");
        assertThat(response).hasContentType("application/problem+json");
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("identity.token.invalid");
    }

    private MvcTestResult get(String uri, String token) {
        return mvc.get().uri(uri).header("Authorization", "Bearer " + token).exchange();
    }

    private JsonNode me(String subject) throws Exception {
        return json(get("/api/me", issuer.accessToken(subject)));
    }

    private List<String> currentUserSpaces(String subject) throws Exception {
        return json(get("/test/current-user", issuer.accessToken(subject)))
                .valueStream()
                .map(JsonNode::asString)
                .toList();
    }

    private static JsonNode json(MvcTestResult response) throws Exception {
        assertThat(response).hasStatusOk();
        return JsonMapper.shared().readTree(response.getResponse().getContentAsString());
    }

    private static String spaceId(JsonNode me) {
        return me.get("spaces").get(0).get("id").asString();
    }

    private long count(String table) {
        return jdbc.sql("select count(*) from " + table).query(Long.class).single();
    }

    private long count(String table, String subject) {
        return jdbc.sql("select count(*) from " + table + " where subject = :subject")
                .param("subject", subject)
                .query(Long.class)
                .single();
    }

    @RestController
    static class CurrentUserController {

        private final CurrentUser currentUser;

        CurrentUserController(CurrentUser currentUser) {
            this.currentUser = currentUser;
        }

        @GetMapping("/test/current-user")
        List<UUID> spaceIds() {
            return List.copyOf(currentUser.spaceIds());
        }
    }
}
