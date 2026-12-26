# Go live: first deployment to AWS

**Goal:** the MVP runs on AWS for its first real users, with CI/CD and cost guardrails live.

**Starts when** the MVP is complete on the local stack: sign-in and personal space (Phase 1), expenses, incomes and categories (Phase 2), a household with split expenses (Phase 3). [Importing entries](deferred-decisions.md) also comes first. Until then nothing is deployed, so there is no AWS spend.

The target architecture has not changed: ADRs 0004 and 0007 to 0011 still apply. Only the timing moved (decided 2026-12-19). To keep this phase small, everything built before it follows the [AWS constraints](aws-constraints.md).

Each step is one pull request. Steps marked **(local)** run on the developer's machine, because they need AWS credentials.

| # | Step | Done when |
|---|---|---|
| G1 | **Infrastructure and guardrails** (local) | CDK app in `infra/` with `GuardrailsStack` (Budgets at €1/€3/€5, Cost Anomaly Detection, a €10 kill switch, tagging) and the GitHub OIDC deploy role. `cdk bootstrap` and the first deploy run locally. Guardrails are deployed before any application resource (ADR-0009). |
| G2 | **Aurora DSQL check** (local) | A DSQL cluster exists. All MVP migrations and the backend run against it. Go or no-go for DSQL versus Neon (ADR-0007). |
| G3 | **Production stacks** (local) | `AuthStack` (Cognito, email and password), `DataStack` (DSQL), `AppStack` (Lambda with SnapStart behind a throttled HTTP API) and `WebStack` (S3 + CloudFront). First full deploy runs locally. Default AWS URLs, no custom domain yet. |
| G4 | **Continuous deployment** | Merging to `main` deploys to production through the GitHub OIDC role. Pull requests from forks build without secrets. |
| G5 | **Google sign-in** | Google added as a Cognito identity provider. Needs an OAuth client created in Google Cloud Console. |

## What G2 must verify

- Every migration and the whole backend against the DSQL limits listed in [AWS constraints](aws-constraints.md#database-aurora-dsql).
- Flyway itself, including its history table and transaction handling.
- Hibernate with its standard PostgreSQL dialect, including schema validation at startup. AWS publishes a DSQL dialect, but the version we saw was built for an older Hibernate.
- `UNIQUE` and primary keys declared inside `CREATE TABLE`, and indexes with `indexAsync` set to `ASYNC`.
- Which error two parallel first sign-ins cause. `RetryingTransactions` expects SQLSTATE `40001` or `23505`.
- Connections and migrations at startup. Flyway and Hibernate open connections today, which does not fit SnapStart.
- IAM authentication: tokens expire, so the connection pool must refresh them. Connections also time out after one hour.

The check comes after the MVP, so a problem found here affects more code than it would have in Phase 1. We accept that because the SQL stays in the shared subset, and Neon (full PostgreSQL) remains the fallback.

## What G3 must include

- A CloudFront route from `/api/*` to the backend, because the frontend calls the API on its own origin.
- A strict Content Security Policy as a response header (ADR-0004).
- Cognito refresh token rotation, which must be turned on, and chosen token lifetimes. Refresh tokens last 30 days by default.
- A second look at keeping tokens in `localStorage`, before any real data goes in (ADR-0004).

## Inputs needed from the owner

| When | What |
|---|---|
| G1 | The alert email address, set as a deploy parameter locally and later as the GitHub secret `ALERT_EMAIL`. It is never committed. AWS sends a confirmation link that must be clicked. |
| G1 | AWS credentials on the local machine for `cdk bootstrap` and the first deploy. |
| G5 | A Google Cloud OAuth client (ID and secret). |

## Notes for planning G1

Collected on 2026-12-19, before the work was postponed. Check them again when G1 starts.

Findings:

- This repository's GitHub OIDC tokens use the [immutable subject format](https://docs.github.com/en/actions/reference/security/oidc), `repo:OWNER@OWNER-ID/REPO@REPO-ID:...`. Trust policies written for the older format do not match.
- One AWS budget allows five alerts. Three actual alerts, three forecast alerts and the kill switch need at least two budgets.
- AWS Budgets actions cannot change Lambda concurrency, so the kill switch needs its own small function, triggered through SNS.
- AWS keeps part of the account's Lambda concurrency unreserved. If the account's quota is low, the reserved concurrency cap (ADR-0009) may need a quota increase first.

Still open:

- Whether the AWS account runs anything else, which decides if budgets cover the whole account or only `project=purseloop`.
- Budget amounts in the account's billing currency, probably USD.
- How the kill switch finds the backend function, and whether it should also stop API Gateway and CloudFront.
- Whether the deploy role trusts `main` or a GitHub `production` environment.
- How much CloudFormation may do during a deploy.
- How to run `cdk diff` on pull requests (ADR-0010) without giving them too much access or printing account IDs in public logs.
