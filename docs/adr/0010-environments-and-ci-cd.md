---
status: Accepted
date: 2026-12-15
---

# 0010. Environments and CI/CD

## Context and problem statement

We need a way to build, test and deploy safely and cheaply, with one developer and two users.

## Decision drivers

- Every change is tested before it reaches users
- No cost for idle environments
- Fast feedback on pull requests
- No long-lived cloud credentials

## Considered options

1. Local + production, GitHub Actions, deploy on merge
2. Local + staging + production
3. Manual deployments

## Decision outcome

Chosen option: **Option 1**.

**Timing (updated 2026-12-19):** production and the deploy pipeline are created in the [go-live phase](../go-live-plan.md), after the MVP. Until then, only the local environment and the pull request checks exist.

### Environments

- **Local:** Docker Compose with PostgreSQL and Keycloak. Backend and frontend run natively. Integration tests use Testcontainers.
- **Production:** AWS, as described in ADR-0007.
- **Migration check:** a second DSQL cluster with fake data only. Every migration runs there before production.
- **Staging** is not created yet. It is added before a public launch (see deferred decisions).

### CI/CD (GitHub Actions, free for public repositories)

- **On pull request:** build and test whatever changed (path filters per `backend/`, `frontend/`, `infra/`), lint, run the translation key check (ADR-0006), and `cdk diff` for infrastructure changes.
- **On merge to `main`:** build, run the migrations on the check cluster, then deploy to production with `cdk deploy`, using GitHub OIDC to assume an AWS role. No stored AWS keys. The role trusts only the GitHub environment `production`, which is limited to `main`.
- Branch protection requires green CI before merging (ADR-0002).

### Consequences

- Good, because CI costs nothing and deployment needs no manual steps.
- Bad, because there is no pre-production environment in AWS, so some DSQL-specific behaviour is first seen in production. We mitigate this by keeping SQL within the DSQL-compatible subset, running migrations on the check cluster first, and verifying the whole backend against a real cluster before the first production deploy.

## Pros and cons of the options

### Staging environment

- Good, because it is a production-like test before release.
- Bad, because it doubles the infrastructure for two users. It is deferred.

### Manual deployments

- Bad, because they are error-prone and not reproducible.

## More information

- Updated 2027-01-02: migrations run on a second DSQL cluster before production.
