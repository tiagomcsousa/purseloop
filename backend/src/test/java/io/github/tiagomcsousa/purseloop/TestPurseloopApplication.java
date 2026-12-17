package io.github.tiagomcsousa.purseloop;

import org.springframework.boot.SpringApplication;

/**
 * Runs the application against a throwaway PostgreSQL container instead of compose.yaml. Start it from the IDE, or
 * with {@code .\gradlew.bat bootTestRun}.
 */
public class TestPurseloopApplication {

    public static void main(String[] args) {
        SpringApplication.from(PurseloopApplication::main)
                .with(TestcontainersConfiguration.class)
                .run(args);
    }
}
