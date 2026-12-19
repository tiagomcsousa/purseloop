# Phase 1: local walking skeleton

**Goal:** a thin end-to-end slice running on the local stack. A user signs in, gets a personal space and sees one screen served by the backend from PostgreSQL.

Nothing is deployed to AWS in this phase. Deployment waits until the MVP is complete (Phases 1 to 3), see the [go-live plan](go-live-plan.md). Until then, everything we build follows the [AWS constraints](aws-constraints.md).

Each step is one pull request, small enough to review in one sitting. Finished steps are marked ✅.

| # | Step | Done when |
|---|---|---|
| 1 ✅ | **Backend skeleton** | Spring Boot 4.x on Java 25, Gradle (Kotlin DSL), Spring Modulith, Flyway, a health endpoint and Testcontainers tests. Docker Compose with PostgreSQL and Keycloak (realm imported automatically). Backend CI runs on pull requests. |
| 2 ✅ | **Frontend skeleton** | Angular (standalone, signals, zoneless), Ionic, PWA, Transloco with PT and EN. Frontend CI runs on pull requests. Branch protection on `main` requires one aggregate `ci-ok` check, so path filters never block a merge. |
| 3 | **Sign-in and personal space** | Spring Security Resource Server, PWA login with Authorization Code + PKCE against Keycloak, and `GET /api/me`. The first call creates the user, their personal space and an `OWNER` membership. One screen shows the user's space. Two pull requests: 3a backend (done) and 3b frontend. |

Step 3 was step 5 until 2026-12-19, when the AWS steps moved to the go-live plan.

## Settled in step 3

This step wrote the first real migrations and authentication code, so it set the patterns that must later work on Aurora DSQL and Cognito:

- **Indexes on both databases, and retrying conflicting writes:** [ADR-0013](adr/0013-persistence-with-jpa-on-aurora-dsql.md).
- **Linking users to sign-in identities, and the token claims we check:** [ADR-0004](adr/0004-authentication-with-oidc.md).
- **Module structure:** [ADR-0012](adr/0012-domain-driven-design.md).

## Decided for Phase 1

- Backend build tool: Gradle.
- Package manager: npm, because it comes with Node and needs no extra setup. `frontend/` and `infra/` are separate projects, each with its own `package-lock.json`.
- Development happens on Windows. Scripts must work there (Gradle tasks or PowerShell, not bash-only), Docker runs on Docker Desktop with WSL 2, and line endings are pinned in `.gitattributes`.
