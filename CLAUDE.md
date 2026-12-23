# Working on Purseloop

Purseloop is a personal finance and household management app: an Angular + Ionic PWA, a Spring Boot modular monolith and AWS serverless infrastructure. Start with the [README](README.md), the [roadmap](docs/roadmap.md) and the [ADRs](docs/adr/README.md). Phases 1 and 2 are complete ([Phase 1 plan](docs/phase-1-plan.md), [Phase 2 plan](docs/phase-2-plan.md)). Phase 3 is next, and its plan is not written yet.

**Current focus: the MVP, running locally only.** The MVP is Phases 1 to 3: sign-in and personal space, expenses and incomes with categories, groups and split expenses. Budgets and recurring items come after go-live. Do not create AWS resources or start on `infra/` before it is complete. AWS is still the target, so everything built now must respect [docs/aws-constraints.md](docs/aws-constraints.md). Say so when a request conflicts with it. Deployment is planned in [docs/go-live-plan.md](docs/go-live-plan.md).

## How we work

- **Step by step.** Propose a short plan and ask open questions before writing code. Wait for an OK before starting a step.
- **One pull request per step**, on a short-lived branch, squash-merged (ADR-0002).
- **Conventional Commits** with module scopes, for example `feat(finance): add income entry`.
- **Domain-driven design** (ADR-0012). Each module is a bounded context with its own model. Use the terms in [GLOSSARY.md](GLOSSARY.md) in code, docs and the API. Use aggregates and value objects where there are real rules, and keep simple CRUD simple. Aggregates refer to each other by ID, and other modules use only a module's public API.
- **Service names:** in the backend, every `@Service` class is named `SomethingService`, for example `CategoryService`.
- **As few comments as possible**, in all code, tests, SQL, configuration and scripts. Write a comment only when the reason behind the code matters and cannot be seen from it: a hidden constraint, a workaround or a surprising choice. Explain why, never what, in one or two lines. Use clear names instead, and no Javadoc or JSDoc that repeats the name. Longer explanations go in the docs, an ADR or the pull request.
- **Everything in English:** code, comments, docs and commit messages. The product UI is PT and EN.
- **Look at every UI change.** Run `npm run screenshots` in `frontend/` and look at the pictures before opening the pull request. Add each new screen to it.
- **Keep the docs current.** Each step's pull request also updates the docs it affects: the module's README, the root README, and the step's ✅ in the phase plan. Before opening it, search all Markdown files, including this one, for statements the change made outdated. When a phase starts or ends, also update the status in the root README and the current phase above.
- **Record decisions.** Significant decisions become ADRs (MADR format, `docs/adr/`). Postponed ones go in [deferred decisions](docs/deferred-decisions.md).

## Hard rules

- **Cost:** no surprise AWS spend. Guardrails are deployed before any application resource. Never add NAT gateways, load balancers, public IPv4 addresses, customer-managed KMS keys, Secrets Manager, provisioned database capacity or log groups without retention, unless a new ADR justifies it (ADR-0009). Tag every resource `project=purseloop`. Log retention is 14 days.
- **Privacy:** never log personal data (emails, names, amounts, descriptions, tokens). Log only IDs (ADR-0011). Data stays in `eu-west-1`.
- **Secrets:** the repository is public. Never commit emails, credentials, account IDs or tokens. Use GitHub secrets or deploy-time parameters. The only exception is local test data (below).
- **Local test data:** `compose.yaml` and `docker/keycloak/` may contain fake users and placeholder passwords, because they protect nothing real. Emails must use the reserved `example.test` domain (RFC 2606), services must bind to `127.0.0.1` only, and none of these values may ever be used outside the local stack. Keep the users listed in `backend/README.md` in step with the realm file.
- **Tenancy:** every tenant-owned table has a `space_id`, and every query is scoped to the current user's spaces, enforced centrally (ADR-0003).
- **Money and time:** exact decimal + ISO currency code, timestamps in UTC, calendar dates as `LocalDate`, UUIDs as identifiers (ADR-0005).
- **SQL must run on Aurora DSQL** and local PostgreSQL. See the limits listed in [AWS constraints](docs/aws-constraints.md) (one DDL per transaction, no triggers, `CREATE INDEX ASYNC`, optimistic concurrency).
- **Sign-in must work with Cognito** as well as local Keycloak: standard OIDC only, nothing specific to Keycloak (ADR-0004, [AWS constraints](docs/aws-constraints.md)).

## Environment

- The owner develops on **Windows**. Docker runs on Docker Desktop with WSL 2. Commands and scripts must work in PowerShell, or run through Gradle or npm, not bash only. Use `gradlew.bat` in instructions for local commands.
- Local stack: Docker Compose (`compose.yaml` at the repo root) with PostgreSQL 16 and Keycloak. The backend starts it on `bootRun`, see [backend/README.md](backend/README.md). Production, from the go-live phase: AWS (ADR-0007), deployed with CDK in TypeScript (ADR-0008).

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
