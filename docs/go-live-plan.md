# Go live: first deployment to AWS

**Goal:** the MVP runs on AWS for its first two users, with CI/CD, cost guardrails and tested backups live.

**Status:** next. The MVP is complete, and nothing is deployed yet. [Importing entries](deferred-decisions.md) comes after go-live.

On 2027-01-02 we decided the hosting again from zero and kept the architecture ([ADR-0007](adr/0007-serverless-hosting-on-aws.md)). Sign-up is closed, there is no custom domain, and spending is at most €7/month.

Each step is one pull request. Steps marked **(local)** run on the developer's machine, because they need AWS credentials.

| # | Step | Done when |
|---|---|---|
| G1 | **Account and guardrails** (local) | Purseloop has its own AWS account. The CDK app in `infra/` has `GuardrailsStack` (Budgets at €1 and €3, Cost Anomaly Detection, a €5 kill switch, tagging) and the GitHub OIDC deploy role. `cdk bootstrap` and the first deploy run locally. Guardrails are deployed before any application resource (ADR-0009). |
| G2 | **Decisive check** (local) | The real backend runs on Lambda with SnapStart against a DSQL cluster, with fake data only. Go or no-go for DSQL and for Lambda, see below. |
| G3 | **Production stacks** (local) | `AuthStack` (Cognito, email and password, closed sign-up), `DataStack` (DSQL), `AppStack` (Lambda with SnapStart behind a throttled HTTP API) and `WebStack` (S3 + CloudFront). First full deploy runs locally, on the free CloudFront address. |
| G4 | **Continuous deployment** | Merging to `main` runs the migrations on the check cluster, then deploys to production through the GitHub OIDC role. Pull requests from forks build without secrets. |
| G5 | **Backups and first use** | Point-in-time recovery is on, one command makes the encrypted monthly copy, and a restore from each has been tested. Both users have an account and the app on their iPhone. |

**Real data goes in only after G5.** Until then, everything on AWS can be deleted and created again.

## What G2 must verify

| Condition | If it fails |
|---|---|
| All migrations and the whole backend work on DSQL | Use Neon (ADR-0007) |
| The first request after a pause is answered in under 5 seconds | Decide the hosting of the backend again |

In detail:

- Every migration and the whole backend against the DSQL limits listed in [AWS constraints](aws-constraints.md#database-aurora-dsql).
- Flyway itself, including its history table and transaction handling. AWS [announced support for DSQL](https://aws.amazon.com/about-aws/whats-new/2026/02/aurora-dsql-launches-tortoise-flyway-prisma) in February 2026.
- Hibernate with its standard PostgreSQL dialect, including schema validation at startup. AWS publishes a DSQL dialect, but the version we saw was built for an older Hibernate.
- The prices of DSQL in Ireland, which we have not confirmed yet.
- `UNIQUE` and primary keys declared inside `CREATE TABLE`, and indexes with `indexAsync` set to `ASYNC`.
- Which error two parallel first sign-ins cause. `RetryingTransactions` expects SQLSTATE `40001` or `23505`.
- Connections and migrations at startup. Flyway and Hibernate open connections today, which does not fit SnapStart.
- IAM authentication: tokens expire, so the connection pool must refresh them. The [AWS JDBC connector](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/SECTION_program-with-jdbc-connector.html) may do this. Connections also time out after one hour.

The DSQL cluster of this check stays afterwards, to test migrations (ADR-0010).

The check comes after the MVP, so a problem found here affects more code than it would have in Phase 1. We accept that because the SQL stays in the shared subset, and Neon (full PostgreSQL) remains the fallback.

## What G3 must include

- A CloudFront route from `/api/*` to the backend, because the frontend calls the API on its own origin.
- A strict Content Security Policy as a response header (ADR-0004).
- Closed sign-up, checked by trying to register. The owner creates both accounts, and their emails are never committed.
- Cognito refresh token rotation, which must be turned on. Access tokens last 1 hour and refresh tokens 30 days (ADR-0004).

## What G5 must include

- A way to make the monthly copy that works in PowerShell. We do not know yet whether `pg_dump` works with DSQL.
- Encryption of the copy, and where its key is kept. The copy must never reach the repository or a GitHub Actions artifact, because both are public.
- A short guide for restoring, written while testing it.

## Inputs needed from the owner

| When | What |
|---|---|
| G1 | A new AWS account for Purseloop, created from the existing one through AWS Organizations, with MFA on the root user. |
| G1 | The alert email address, set as a deploy parameter locally and later as the GitHub secret `ALERT_EMAIL`. It is never committed. AWS sends a confirmation link that must be clicked. |
| G1 | AWS credentials on the local machine for `cdk bootstrap` and the first deploy. |
| G3 | The email address of each user, typed when creating the accounts and never committed. |
| G5 | Both iPhones, and a place for the encrypted copies. |

## Notes for planning G1

Collected on 2026-12-19 and updated on 2027-01-02. Check them again when G1 starts.

Findings:

- This repository's GitHub OIDC tokens use the [immutable subject format](https://docs.github.com/en/actions/reference/security/oidc), `repo:OWNER@OWNER-ID/REPO@REPO-ID:...`. Trust policies written for the older format do not match.
- One AWS budget allows five alerts. Two actual alerts, two forecast alerts and the kill switch fit in one.
- AWS Budgets actions cannot change Lambda concurrency, so the kill switch needs its own small function, triggered through SNS.
- AWS keeps part of the account's Lambda concurrency unreserved. If the account's quota is low, the reserved concurrency cap (ADR-0009) may need a quota increase first.

Still open:

- Budget amounts in the account's billing currency, probably USD.
- How the kill switch finds the backend function, and whether it should also stop API Gateway and CloudFront.
- Whether the deploy role trusts `main` or a GitHub `production` environment.
- How much CloudFormation may do during a deploy.
- How to run `cdk diff` on pull requests (ADR-0010) without giving them too much access or printing account IDs in public logs.
