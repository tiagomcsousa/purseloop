# Phase 1: local walking skeleton

**Goal:** a thin end-to-end slice running on the local stack. A user signs in, gets a personal space and sees one screen served by the backend from PostgreSQL.

Nothing is deployed to AWS in this phase. Deployment waits until the MVP is complete (Phases 1 to 3), see the [go-live plan](go-live-plan.md). Until then, everything we build follows the [AWS constraints](aws-constraints.md).

Each step is one pull request, small enough to review in one sitting. Finished steps are marked ✅.

| # | Step | Done when |
|---|---|---|
| 1 ✅ | **Backend skeleton** | Spring Boot 4.x on Java 25, Gradle (Kotlin DSL), Spring Modulith, Flyway, a health endpoint and Testcontainers tests. Docker Compose with PostgreSQL and Keycloak (realm imported automatically). Backend CI runs on pull requests. |
| 2 ✅ | **Frontend skeleton** | Angular (standalone, signals, zoneless), Ionic, PWA, Transloco with PT and EN. Frontend CI runs on pull requests. Branch protection on `main` requires one aggregate `ci-ok` check, so path filters never block a merge. |
| 3 | **Sign-in and personal space** | Spring Security Resource Server, PWA login with Authorization Code + PKCE against Keycloak, and `GET /api/me`. The first call creates the user, their personal space and an `OWNER` membership. One screen shows the user's space. |

Step 3 was step 5 until 2026-12-19, when the AWS steps moved to the go-live plan.

## To settle when planning step 3

This step writes the first real migrations and the first authentication code, so it sets the patterns that must later work on Aurora DSQL and Cognito:

- How one migration file can create an index on both databases (DSQL requires `CREATE INDEX ASYNC`, PostgreSQL rejects it).
- The shared retry for conflicting writes.
- How a user is linked to their sign-in identity, so that moving to Cognito and adding Google later does not change user IDs.
- Which token claims the backend checks, given that Keycloak and Cognito access tokens differ.

## Decided for Phase 1

- Backend build tool: Gradle.
- Package manager: npm, because it comes with Node and needs no extra setup. `frontend/` and `infra/` are separate projects, each with its own `package-lock.json`.
- Development happens on Windows. Scripts must work there (Gradle tasks or PowerShell, not bash-only), Docker runs on Docker Desktop with WSL 2, and line endings are pinned in `.gitattributes`.
