# Phase 1: walking skeleton

**Goal:** a thin end-to-end slice deployed to AWS. A user signs in, gets a personal space and sees one screen served by the backend from Aurora DSQL. CI/CD and cost guardrails are live.

Each step is one pull request, small enough to review in one sitting. Steps marked **(local)** run on the developer's machine, because they need AWS credentials or Docker. Finished steps are marked ✅.

| # | Step | Done when |
|---|---|---|
| 1 ✅ | **Backend skeleton** | Spring Boot 4.x on Java 25, Gradle (Kotlin DSL), Spring Modulith, Flyway, a health endpoint and Testcontainers tests. Docker Compose with PostgreSQL and Keycloak (realm imported automatically). Backend CI runs on pull requests. |
| 2 ✅ | **Frontend skeleton** | Angular (standalone, signals, zoneless), Ionic, PWA, Transloco with PT and EN. Frontend CI runs on pull requests. Branch protection on `main` requires one aggregate `ci-ok` check, so path filters never block a merge. |
| 3 | **Infrastructure and guardrails** (local) | CDK app in `infra/` with `GuardrailsStack` (Budgets at €1/€3/€5, Cost Anomaly Detection, a €10 kill switch, tagging) and the GitHub OIDC deploy role. `cdk bootstrap` and the first deploy run locally. Guardrails are deployed before any application resource (ADR-0009). |
| 4 | **Aurora DSQL check** (local) | A DSQL cluster exists. Our first Flyway migrations and a small Spring + Hibernate app run against it. Go or no-go for DSQL versus Neon (ADR-0007). |
| 5 | **Sign-in and personal space, locally** | Spring Security Resource Server, PWA login with Authorization Code + PKCE against Keycloak, and `GET /api/me`. The first call creates the user, their personal space and an `OWNER` membership. One screen shows the user's space. |
| 6 | **Production stacks** (local) | `AuthStack` (Cognito, email and password), `DataStack` (DSQL), `AppStack` (Lambda with SnapStart behind a throttled HTTP API) and `WebStack` (S3 + CloudFront). First full deploy runs locally. Default AWS URLs, no custom domain yet. |
| 7 | **Continuous deployment** | Merging to `main` deploys to production through the GitHub OIDC role. Pull requests from forks build without secrets. |
| 8 | **Google sign-in** | Google added as a Cognito identity provider. Needs an OAuth client created in Google Cloud Console. |

## What step 4 must verify

Aurora DSQL is PostgreSQL-compatible, not PostgreSQL. As of December 2026 ([unsupported features](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-postgresql-compatibility-unsupported-features.html)):

- One DDL statement per transaction, and DDL and DML cannot share a transaction. Flyway migrations must work with this.
- Indexes are created with `CREATE INDEX ASYNC`, which plain PostgreSQL does not understand. Local and production migrations must stay compatible.
- Authentication uses IAM tokens that expire, so the connection pool must refresh them. Connections also time out after one hour.
- Optimistic concurrency: conflicting writes fail at commit and must be retried.
- A transaction can modify at most 3,000 rows.
- Collation is `C` only, so locale-aware sorting (for example Portuguese names) happens in the application.
- No triggers, no temporary tables, and most likely no Row-Level Security.
- Foreign keys **are** supported, including `ON DELETE CASCADE` ([announced August 2026](https://aws.amazon.com/about-aws/whats-new/2026/08/aurora-dsql-foreign-key-constraints/)).

## Inputs needed from the owner

| When | What |
|---|---|
| Step 3 | The alert email address, set as a deploy parameter locally and later as the GitHub secret `ALERT_EMAIL`. It is never committed. AWS sends a confirmation link that must be clicked. |
| Step 3 | AWS credentials on the local machine for `cdk bootstrap` and the first deploy. |
| Step 8 | A Google Cloud OAuth client (ID and secret). |

## Decided for Phase 1

- Backend build tool: Gradle.
- Package manager: npm, because it comes with Node and needs no extra setup. `frontend/` and `infra/` are separate projects, each with its own `package-lock.json`.
- Development happens on Windows. Scripts must work there (Gradle tasks or PowerShell, not bash-only), Docker runs on Docker Desktop with WSL 2, and line endings are pinned in `.gitattributes`.
- No custom domain yet.
