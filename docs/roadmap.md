# Roadmap

Each phase settles its own detailed requirements when it starts. Phase 0 only covers cross-cutting decisions.

| Phase | Goal | Done when |
|---|---|---|
| **0. Foundations** | Cross-cutting decisions recorded as ADRs | ADRs 0001–0011 accepted |
| **1. Walking skeleton** | End-to-end slice running locally ([plan](phase-1-plan.md)) | A user can sign in, gets a personal space and sees one screen served by the backend from PostgreSQL |
| **2. Personal finance** | Track personal expenses and incomes | Expenses, incomes and categories |
| **3. Groups and split expenses** | Share expenses with others | Groups (household, trip, friends), owner/member roles, invitations, split expenses, "who owes whom" balance |
| **Go live** | First deployment to AWS ([plan](go-live-plan.md)) | The MVP runs on AWS with Aurora DSQL and Cognito, including Google sign-in. CI/CD and cost guardrails are live. |
| **2, part two. Budgets and recurring items** | Plan spending, not only record it | *After go-live, not planned yet.* Monthly spending limits, and entries that repeat automatically |
| **4. Shopping list** | Shared offline-first list | *Future, not planned yet.* Offline sync strategy is decided here. |
| **5. Pantry** | Opening/expiry dates and alerts | *Future, not planned yet.* |

## Notes for planning Phase 2

- **Start with a design round** for navigation and the space screens, before building any. The left menu and overall look of the Phase 1 prototype were rejected, so start from new ideas. The welcome page, icon and colours are settled.
- **Every screen works on phone and desktop**, see the [frontend README](../frontend/README.md#screen-sizes).
- **The central space filter comes first**, before any finance endpoint. Step 3 of Phase 1 had no tenant-owned table to protect, so it only provides the list of spaces the current user can access (`CurrentUser` in the `identity` module).
- By default, Hibernate filters do not apply when an entity is loaded by its ID. Tests must cover that case.
- Space settings (default currency and timezone, ADR-0003) are added when finance first needs them.

## MVP first, then AWS

Phases 1 to 3 are the MVP. They are built and run on the local stack only, so there is no AWS work or spend until the app is worth deploying. Budgets and recurring items are not part of the MVP. AWS remains the target, and everything built before go-live follows the [AWS constraints](aws-constraints.md).

## Before a public launch

Revisit everything in [deferred decisions](deferred-decisions.md), in particular the license, privacy policy, terms and account deletion.
