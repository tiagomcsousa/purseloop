package io.github.tiagomcsousa.purseloop.identity;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.DynamicPropertyRegistrar;

@TestConfiguration(proxyBeanMethods = false)
public class TestIssuerConfiguration {

    @Bean
    TestIssuer testIssuer() {
        return new TestIssuer();
    }

    @Bean
    DynamicPropertyRegistrar testIssuerProperties(TestIssuer issuer) {
        return registry -> registry.add("spring.security.oauth2.resourceserver.jwt.issuer-uri", issuer::uri);
    }
}
