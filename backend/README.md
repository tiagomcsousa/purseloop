# Backend

Spring Boot 4.2 modular monolith (Spring Modulith) on Java 25, built with Gradle (Kotlin DSL). Base package: `io.github.tiagomcsousa.purseloop`.

## Prerequisites

- JDK 25 (Temurin). Gradle itself comes with the wrapper, so no global install is needed.
- Docker Desktop running, for the local stack and for the tests.

## Commands

Run from `backend/` in PowerShell:

| Command | What it does |
|---|---|
| `.\gradlew.bat bootRun` | Starts `../compose.yaml` (PostgreSQL and Keycloak) if needed, then the app on http://localhost:8080 |
| `.\gradlew.bat bootTestRun` | Starts the app against a throwaway Testcontainers PostgreSQL, ignoring `compose.yaml` |
| `.\gradlew.bat build` | Formatting check, tests and the jar. This is what CI runs. |
| `.\gradlew.bat spotlessApply` | Formats the code (palantir-java-format) |
| `docker compose down` | Stops the local stack (run from the repo root). Add `-v` to also delete the local database. |

Health check: http://localhost:8080/actuator/health

## Local stack

`bootRun` uses Spring Boot's Docker Compose support. It starts the containers in `compose.yaml` and waits until they are healthy. It also points the datasource at the PostgreSQL container, so there is no datasource configuration for local runs. When the app stops, the containers keep running, so the next start only checks them (a few seconds).

| Service | Address | Login |
|---|---|---|
| PostgreSQL 16 | `localhost:5432`, database `purseloop` | `purseloop` / `purseloop` |
| Keycloak | http://localhost:8081 (admin console at `/admin`) | `admin` / `admin` |

Keycloak imports the `purseloop` realm from [`docker/keycloak/purseloop-realm.json`](../docker/keycloak/purseloop-realm.json) every time its container is created. It has no volume, so `docker compose up -d --force-recreate keycloak` resets it to the committed file.

| Test user | Email | Password | `sub` (fixed) |
|---|---|---|---|
| `ana` | `ana@example.test` | `purseloop` | `9da33b23-574e-41a2-a2f6-3b225f5b95ce` |
| `bruno` | `bruno@example.test` | `purseloop` | `d0bdf2ae-6ab6-45f7-bff3-43f7c83dc41d` |

Two users exist so that space isolation (ADR-0003) can be tested. These values are local placeholders, not secrets: see "Local test data" in [CLAUDE.md](../CLAUDE.md).

## Tests

- `ModularityTests`: Spring Modulith treats each direct subpackage of the base package as a module, and fails the build if a module uses another module's internals or if modules depend on each other in a cycle.
- `ApplicationIntegrationTests`: starts the whole app against `postgres:16` in Testcontainers and checks health and Flyway. It adds a test-only migration from `src/test/resources/db/testmigration`. Real migrations go in `src/main/resources/db/migration` (from Phase 1, step 3) and must also run on Aurora DSQL, see [AWS constraints](../docs/aws-constraints.md).
