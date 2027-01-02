# Roadmap

Each phase settles its own detailed requirements when it starts. Phase 0 only covers cross-cutting decisions.

| Phase | Goal | Done when |
|---|---|---|
| **0. Foundations** | Cross-cutting decisions recorded as ADRs | ADRs 0001–0011 accepted |
| **1. Walking skeleton** | End-to-end slice running locally ([plan](phase-1-plan.md)) | A user can sign in, gets a personal space and sees one screen served by the backend from PostgreSQL |
| **2. Personal finance** | Track personal expenses and incomes ([plan](phase-2-plan.md)) | A user can record expenses and incomes by category, and see totals for a month or a year |
| **3. Household** | Share the expenses of a home ([plan](phase-3-plan.md)) | Members can join a household, split its expenses, pay some from a shared account, and see what each of them still has to pay |
| **Go live** | First deployment to AWS, for two users ([plan](go-live-plan.md)) | The MVP runs on AWS with Aurora DSQL and Cognito, with closed sign-up. CI/CD, cost guardrails and tested backups are live, and the app is on both iPhones. |
| **Importing entries** | Bring in entries from a file | *After go-live, not planned yet.* Starts with a prototype, see [deferred decisions](deferred-decisions.md) |
| **2, part two. Budgets and recurring items** | Plan spending, not only record it | *After go-live, not planned yet.* Monthly spending limits, and entries that repeat automatically, such as the rent or a monthly transfer to the shared account |
| **3, part two. Other groups** | Share expenses outside the home | *After go-live, not planned yet.* Groups for trips and friends |
| **4. Shopping list** | Offline-first list for the household | *Future, not planned yet.* Offline sync strategy is decided here. |
| **5. Pantry** | Opening/expiry dates and alerts for the household | *Future, not planned yet.* |

## MVP first, then AWS

Phases 1 to 3 are the MVP. They are built and run on the local stack only, so there is no AWS work or spend until the app is worth deploying. Go-live comes next. Importing entries, budgets, recurring items and other groups come after it. AWS remains the target, and everything built before go-live follows the [AWS constraints](aws-constraints.md).

## Before a public launch

Revisit everything in [deferred decisions](deferred-decisions.md), in particular the license, privacy policy, terms and account deletion.
