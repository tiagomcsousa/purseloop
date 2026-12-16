---
status: Accepted
date: 2026-12-15
---

# 0008. Infrastructure as code with AWS CDK (TypeScript)

## Context and problem statement

All AWS resources, including the cost guardrails (ADR-0009), must be reproducible and reviewed like code. Nothing should be created by hand in the console.

## Decision drivers

- Existing experience with AWS CDK, none with Terraform
- The project already introduces several new technologies, so adding another learning curve should be avoided
- Good documentation and examples

## Considered options

1. AWS CDK in TypeScript
2. AWS CDK in Java
3. Terraform

## Decision outcome

Chosen option: **AWS CDK in TypeScript**, in `infra/`.

- CDK is written in TypeScript, so that is where the best documentation, examples and tooling are. TypeScript is already used in the Angular frontend.
- Stacks are split by lifecycle, for example: `GuardrailsStack` (budgets, alarms, kill switch), `AuthStack` (Cognito), `DataStack` (DSQL), `AppStack` (Lambda, API, scheduler) and `WebStack` (S3, CloudFront).
- Deployment runs from GitHub Actions (ADR-0010), authenticated with GitHub OIDC. There are no long-lived AWS keys.

### Consequences

- Good, because it builds on existing knowledge and the infrastructure is type-checked.
- Bad, because the infrastructure is AWS-only. That is acceptable since the whole platform is AWS.
- Neutral: Terraform remains an optional learning exercise later.
