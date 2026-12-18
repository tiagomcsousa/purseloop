package io.github.tiagomcsousa.purseloop;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
class TestcontainersConfiguration {

    /** Same major version as compose.yaml. Aurora DSQL is PostgreSQL 16 compatible. */
    static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16");

    /** {@code @ServiceConnection} points the application's datasource at this container. */
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgresContainer() {
        return new PostgreSQLContainer(POSTGRES_IMAGE);
    }
}
