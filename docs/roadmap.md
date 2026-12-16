# Roadmap

Each phase settles its own detailed requirements when it starts. Phase 0 only covers cross-cutting decisions.

| Phase | Goal | Done when |
|---|---|---|
| **0. Foundations** | Cross-cutting decisions recorded as ADRs | ADRs 0001–0011 accepted |
| **1. Walking skeleton** | End-to-end slice deployed to AWS ([plan](phase-1-plan.md)) | A user can sign in, gets a personal space, sees one screen served by the backend from Aurora DSQL. CI/CD and cost guardrails are live. |
| **2. Personal finance** | Track personal expenses and incomes | Expenses, incomes, categories; then budgets and recurring items |
| **3. Groups and split expenses** | Share expenses with others | Groups (household, trip, friends), owner/member roles, invitations, split expenses, "who owes whom" balance |
| **4. Shopping list** | Shared offline-first list | *Future, not planned yet.* Offline sync strategy is decided here. |
| **5. Pantry** | Opening/expiry dates and alerts | *Future, not planned yet.* |

## Before a public launch

Revisit everything in [deferred decisions](deferred-decisions.md), in particular the license, privacy policy, terms and account deletion.
