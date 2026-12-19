package io.github.tiagomcsousa.purseloop;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.tiagomcsousa.purseloop.identity.TestIssuer;
import io.github.tiagomcsousa.purseloop.identity.TestIssuerConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@SpringBootTest(properties = "spring.flyway.locations=classpath:db/migration,classpath:db/testmigration")
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, TestIssuerConfiguration.class})
class ApplicationIntegrationTests {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    TestIssuer issuer;

    @Test
    void healthIsUpWithoutDetails() {
        assertThat(mvc.get().uri("/actuator/health"))
                .hasStatusOk()
                .bodyJson()
                .isLenientlyEqualTo("""
                        {"status": "UP"}
                        """)
                .doesNotHavePath("$.components");
    }

    @Test
    void flywayRunsMigrationsOnStartup() {
        var applied = jdbc.sql("select count(*) from flyway_schema_history where script = :script and success")
                .param("script", "R__flyway_wiring_check.sql")
                .query(Integer.class)
                .single();

        assertThat(applied).isEqualTo(1);
    }

    @Test
    void otherActuatorEndpointsAreNotExposed() {
        var token = "Bearer " + issuer.accessToken("someone");

        assertThat(mvc.get().uri("/actuator/env").header("Authorization", token))
                .hasStatus(404);
    }
}
