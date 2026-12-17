package io.github.tiagomcsousa.purseloop;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

/**
 * Each direct subpackage of the base package is an application module. This test fails when one module reaches into
 * another module's internal packages, or when modules depend on each other in a cycle.
 */
class ModularityTests {

    private final ApplicationModules modules = ApplicationModules.of(PurseloopApplication.class);

    @Test
    void modulesRespectTheirBoundaries() {
        modules.verify();
    }
}
