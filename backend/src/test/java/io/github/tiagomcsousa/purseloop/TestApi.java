package io.github.tiagomcsousa.purseloop;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.identity.TestIssuer;
import java.io.UnsupportedEncodingException;
import java.util.UUID;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@TestComponent
public class TestApi {

    private final MockMvcTester mvc;
    private final TestIssuer issuer;

    TestApi(MockMvcTester mvc, TestIssuer issuer) {
        this.mvc = mvc;
        this.issuer = issuer;
    }

    public Person signUp(String name) {
        var subject = name + "-" + UUID.randomUUID();
        var me = json(send(subject, HttpMethod.GET, "/api/me", null));
        return new Person(
                subject,
                me.get("id").asString(),
                me.get("spaces").get(0).get("id").asString());
    }

    public static JsonNode json(MvcTestResult response) {
        assertThat(response).hasStatus2xxSuccessful();
        try {
            return JsonMapper.shared().readTree(response.getResponse().getContentAsString());
        } catch (UnsupportedEncodingException exception) {
            throw new IllegalStateException(exception);
        }
    }

    public static void assertProblem(MvcTestResult response, int status, String code) {
        assertThat(response).hasStatus(status).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo(code);
    }

    private MvcTestResult send(String subject, HttpMethod method, String uri, String body) {
        var request = mvc.method(method).uri(uri).header("Authorization", "Bearer " + issuer.accessToken(subject));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return request.exchange();
    }

    public class Person {

        private final String subject;
        private final String id;
        private final String spaceId;

        private Person(String subject, String id, String spaceId) {
            this.subject = subject;
            this.id = id;
            this.spaceId = spaceId;
        }

        public String id() {
            return id;
        }

        public String spaceId() {
            return spaceId;
        }

        public String space(String path) {
            return "/api/spaces/" + spaceId + path;
        }

        public String category(String kind, String starterKey) {
            return json(get(space("/categories")))
                    .valueStream()
                    .filter(category -> category.get("kind").asString().equals(kind)
                            && category.get("starterKey").asString().equals(starterKey))
                    .findFirst()
                    .orElseThrow()
                    .get("id")
                    .asString();
        }

        public MvcTestResult get(String uri) {
            return send(subject, HttpMethod.GET, uri, null);
        }

        public MvcTestResult put(String uri, Object body) {
            return send(subject, HttpMethod.PUT, uri, JsonMapper.shared().writeValueAsString(body));
        }

        public MvcTestResult delete(String uri) {
            return send(subject, HttpMethod.DELETE, uri, null);
        }

        public MvcTestResult post(String uri, Object body) {
            return send(subject, HttpMethod.POST, uri, JsonMapper.shared().writeValueAsString(body));
        }
    }
}
