# Purseloop

> Personal finances and household management in one app.

Purseloop is a personal and portfolio project: a single app to manage personal finances, shared expenses with other people, and (later) household logistics such as a shared shopping list and a pantry.

**Status:** Phase 1 (local walking skeleton) and Phase 2 (personal finance) are complete, see the [Phase 1 plan](docs/phase-1-plan.md) and the [Phase 2 plan](docs/phase-2-plan.md). Phase 3 (household) is in progress, see the [Phase 3 plan](docs/phase-3-plan.md) and the [roadmap](docs/roadmap.md). The app runs only locally until the MVP (Phases 1 to 3) is complete, then it is deployed to AWS ([go-live plan](docs/go-live-plan.md)). Phase 0 decisions are recorded as [ADRs](docs/adr/README.md).

## Modules

| Module | What it does | Phase |
|---|---|---|
| Personal finance | Track your own expenses and incomes in a private personal space | 2 |
| Household | Split the expenses of a home, with or without a shared account, and see what each member still has to pay | 3 |
| Other groups | The same for trips and friends | 3, part two (future) |
| Shopping list | Shared, offline-first shopping list | 4 (future) |
| Pantry | Products with opening and expiry dates, with alerts | 5 (future) |

See the [roadmap](docs/roadmap.md).

## Stack

This is the target stack. AWS services are not in use yet: until go-live, PostgreSQL and Keycloak in Docker stand in for Aurora DSQL and Cognito. [AWS constraints](docs/aws-constraints.md) lists what keeps the code compatible.

- **Frontend:** Angular (standalone, signals, zoneless) + Ionic components, delivered as a PWA. Capacitor can wrap it later for the app stores.
- **Backend:** Java + Spring Boot as a modular monolith (Spring Modulith), Flyway migrations.
- **Database:** Aurora DSQL (PostgreSQL-compatible), see [ADR-0007](docs/adr/0007-serverless-hosting-on-aws.md).
- **Auth:** OIDC. Amazon Cognito in production, Keycloak locally.
- **Infrastructure:** AWS (Ireland, `eu-west-1`), defined with AWS CDK in TypeScript.
- **CI/CD:** GitHub Actions. Build and tests now, deployment from go-live.

## Repository layout

```
backend/    Spring Boot modular monolith
frontend/   Angular + Ionic PWA
infra/      AWS CDK (TypeScript), empty until go-live
docs/       Roadmap, plans, AWS constraints, ADRs, deferred decisions
dev.ps1     Starts or restarts the backend and frontend locally
```

## Running locally

With Docker Desktop running, and the prerequisites of the [backend](backend/README.md) and the [frontend](frontend/README.md) installed, run from the repository root in PowerShell:

| Command | What it does |
|---|---|
| `.\dev.ps1` | Starts the backend and frontend, each in its own window, or restarts them if they already run |
| `.\dev.ps1 backend` | Only the backend. `frontend` works the same way. |
| `.\dev.ps1 -Stop` | Stops both. The Docker containers keep running. |

The app is then on http://localhost:4200.

## Foundations

These choices were made before the ADR process started. They are summarised here rather than as retroactive ADRs.

- **PWA first.** One Angular codebase for both of us on iPhone, with no native development needed. Capacitor keeps the App Store open as an option.
- **Modular monolith.** One deployable unit with strict module boundaries (Spring Modulith). This gives clean separation without the operational cost of microservices.
- **Domain-driven design.** Each module is a bounded context with its own model, and the shared language is in the [glossary](GLOSSARY.md) (see [ADR-0012](docs/adr/0012-domain-driven-design.md)).
- **Multi-tenancy from day one.** Every record belongs to a space (see [ADR-0003](docs/adr/0003-tenancy-personal-space-and-groups.md)).
- **Identifiers are UUIDs.** Money always carries its currency, and timestamps are UTC (see [ADR-0005](docs/adr/0005-money-and-time-representation.md)).
- **GDPR by design.** EU hosting, data export, and a data model that makes deletion straightforward.
- **English** for code and documentation. The product is available in Portuguese and English.

## Architecture decisions

All significant decisions are recorded as ADRs in [`docs/adr`](docs/adr/README.md). Open questions that were consciously postponed are tracked in [deferred decisions](docs/deferred-decisions.md). Reviews follow the [coding standards](CODING_STANDARDS.md).

## License

No license yet: all rights reserved. See [deferred decisions](docs/deferred-decisions.md).
