---
status: Accepted
date: 2026-12-15
---

# 0007. Serverless hosting on AWS

## Context and problem statement

For a long time Purseloop will have two users. Hosting must cost close to nothing, while staying on AWS in an EU region (GDPR) and remaining a credible architecture for a portfolio. The AWS account belongs to an existing organization, so it gets no new-customer credits and no 12-month free tier. Only "always free" offers apply.

## Decision drivers

- Monthly cost close to €0 at our usage
- EU data residency
- Little to operate (no servers to patch, no manual backups)
- Responsive enough that logging an expense feels instant
- Keep Spring Boot and SQL migrations, and be able to move to full PostgreSQL later

## Considered options

1. **Lambda + Aurora DSQL** (always-free tier, PostgreSQL-compatible)
2. Lambda + Neon (serverless PostgreSQL, free tier, outside AWS)
3. A single EC2 instance running the backend and PostgreSQL in Docker
4. Lambda + Aurora Serverless v2 with scale-to-zero
5. ECS Fargate + Application Load Balancer + RDS

## Decision outcome

Chosen option: **Option 1, Lambda + Aurora DSQL**, in **Ireland (`eu-west-1`)**.

| Concern | Service |
|---|---|
| PWA hosting | S3 + CloudFront |
| Identity | Cognito (ADR-0004) |
| Backend | Spring Boot on AWS Lambda with SnapStart, behind API Gateway (HTTP API) |
| Database | Aurora DSQL, IAM authentication, no VPC needed |
| Scheduled jobs | EventBridge Scheduler invoking the backend (for example recurring items) |
| Configuration | SSM Parameter Store (standard tier) |

Aurora DSQL is in the always-free offers (100,000 DPUs and 1 GiB of storage per month at decision time), which is far above our expected usage. Because it is reached over IAM-authenticated public endpoints, the Lambda does not need a VPC or a NAT gateway.

**This must be validated at the start of the [go-live phase](../go-live-plan.md)**, before the production stacks are built, with two conditions:

- **Database:** every migration and the whole backend work on DSQL. If not, we fall back to option 2 (Neon).
- **Cold start:** the first request after a pause is answered in under 5 seconds. If not, we decide the hosting of the backend again.

**Backups:** point-in-time recovery is on, and covers mistakes and bugs. Once a month, the owner also makes an encrypted copy outside AWS, for the case where the whole account is lost. A restore is tested before any real data goes in.

### Consequences

- Good, because the expected monthly bill is close to €0, with no servers to manage and backups that run by themselves, apart from the monthly copy.
- Good, because there is no database cold start.
- Bad, because DSQL is PostgreSQL-*compatible*, with limitations:
  - one DDL statement per transaction, and DDL and DML cannot share a transaction, so Flyway migrations stay small (one schema change per file);
  - no temporary tables and no triggers;
  - PostgreSQL Row-Level Security is most likely unavailable, so tenancy is enforced in the application only (ADR-0003);
  - optimistic concurrency, so conflicting writes can fail and must be retried (one shared retry mechanism).
- Bad, because Spring on Lambda needs SnapStart and some care with startup time and connection handling.
- Neutral: everything we write is a subset of PostgreSQL, so moving to Neon or RDS later needs no schema redesign.

## Pros and cons of the options

### Neon

- Good, because it is full PostgreSQL (including RLS) with a free tier and fast wake-up.
- Bad, because it is outside AWS, which adds a second vendor and data processor.

### EC2 + Docker

- Good, because it is full PostgreSQL and always warm.
- Bad, because it costs roughly €7–10/month on this account, and we would own patching, backups and disk.

### Aurora Serverless v2 (scale to zero)

- Bad, because resuming after a pause takes about 15 seconds or more, and it needs VPC networking that adds cost.

### ECS Fargate + ALB + RDS

- Bad, because it costs roughly €40–70/month. It is reasonable for a real product, but too much for two users.

## Reviewed on 2027-01-02

With the MVP complete, we decided the hosting again from zero, without assuming AWS. The priorities, in order: lowest cost (at most €7/month), AWS for the portfolio, then speed and simplicity. The owner prefers not to manage a server, and accepts a first request of up to 5 seconds. The decision stays the same.

Alternatives outside AWS that we considered:

| Option | Why not |
|---|---|
| One Hetzner server with everything, about €6/month plus VAT | Patching, backups and recovery would be ours |
| Fly.io, always on, and Neon, about $7/month | Costs the whole budget and is not AWS |
| Google Cloud Run and Neon | Free only when it stops while idle, which means slow starts for Spring Boot. Always on, it costs about $13/month. |

Neon remains the fallback and not the choice, because it is a second company with our data, its free plan restores only the last 6 hours, and writes fail above 1 GB. In exchange for DSQL, every future feature has to respect its limits.

## More information

- Updated 2027-01-02: reviewed the decision, and added the cold start limit and the backups.
- [Point-in-time recovery in Aurora DSQL](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/point-in-time-recovery.html)
- [Lambda SnapStart](https://docs.aws.amazon.com/lambda/latest/dg/snapstart.html)
- Updated 2026-12-19: deployment, and with it the DSQL validation, moved from Phase 1 to after the MVP. The decision itself is unchanged. Until then, code follows the [AWS constraints](../aws-constraints.md).
- [Aurora DSQL unsupported PostgreSQL features](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-postgresql-compatibility-unsupported-features.html)
- [AWS always-free database offers](https://aws.amazon.com/free/database/)
