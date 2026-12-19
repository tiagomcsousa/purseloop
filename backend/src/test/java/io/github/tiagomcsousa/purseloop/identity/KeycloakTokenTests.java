package io.github.tiagomcsousa.purseloop.identity;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.TestcontainersConfiguration;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.Transferable;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@Import(TestcontainersConfiguration.class)
class KeycloakTokenTests {

    private static final Path REPOSITORY = Path.of("..");

    @Container
    static final GenericContainer<?> KEYCLOAK = new GenericContainer<>(imageFromCompose())
            .withCommand("start-dev", "--import-realm")
            .withCopyToContainer(Transferable.of(realm()), "/opt/keycloak/data/import/purseloop-realm.json")
            .withExposedPorts(8080)
            .waitingFor(Wait.forHttp("/realms/purseloop").forPort(8080).withStartupTimeout(Duration.ofMinutes(3)));

    @DynamicPropertySource
    static void issuer(DynamicPropertyRegistry registry) {
        registry.add("spring.security.oauth2.resourceserver.jwt.issuer-uri", KeycloakTokenTests::issuerUri);
    }

    @Autowired
    MockMvcTester mvc;

    @Test
    void accessTokenIsAccepted() throws Exception {
        assertThat(callMe(tokens("purseloop-web").get("access_token"))).hasStatusOk();
    }

    @Test
    void idTokenIsRejected() throws Exception {
        assertThat(callMe(tokens("purseloop-web").get("id_token"))).hasStatus(401);
    }

    @Test
    void accessTokenOfAnotherClientIsRejected() throws Exception {
        assertThat(callMe(tokens("another-client").get("access_token"))).hasStatus(401);
    }

    private MockMvcTester.MockMvcRequestBuilder callMe(JsonNode token) {
        return mvc.get().uri("/api/me").header("Authorization", "Bearer " + token.asString());
    }

    private static JsonNode tokens(String clientId) throws Exception {
        var form = "grant_type=password&scope=openid&username=ana&password=purseloop&client_id=" + clientId;
        var request = HttpRequest.newBuilder(URI.create(issuerUri() + "/protocol/openid-connect/token"))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form))
                .build();
        try (var client = HttpClient.newHttpClient()) {
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
            return JsonMapper.shared().readTree(response.body());
        }
    }

    private static String issuerUri() {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080) + "/realms/purseloop";
    }

    private static String realm() {
        var realm = (ObjectNode) JsonMapper.shared().readTree(read("docker/keycloak/purseloop-realm.json"));
        var web = (ObjectNode) realm.get("clients").get(0);
        // Only in this copy: the committed realm must not allow password sign-in.
        web.put("directAccessGrantsEnabled", true);
        realm.withArray("clients")
                .addPOJO(Map.of("clientId", "another-client", "publicClient", true, "directAccessGrantsEnabled", true));
        return realm.toString();
    }

    private static String imageFromCompose() {
        return read("compose.yaml")
                .lines()
                .map(String::strip)
                .filter(line -> line.startsWith("image: quay.io/keycloak/"))
                .map(line -> line.substring("image: ".length()))
                .findFirst()
                .orElseThrow();
    }

    private static String read(String file) {
        try {
            return Files.readString(REPOSITORY.resolve(file));
        } catch (IOException exception) {
            throw new IllegalStateException("Cannot read " + file, exception);
        }
    }
}
