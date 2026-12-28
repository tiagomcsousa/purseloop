---
status: Accepted
date: 2026-12-15
---

# 0003. Tenancy: personal space and groups

## Context and problem statement

Purseloop holds private personal finances and, later, expenses shared with other people (a partner, a household, a trip with friends). Data must never leak between people who should not see it. Adding tenancy late is expensive, so the model is decided now. Details of each module are decided in its own phase.

## Decision drivers

- Private data must stay private by construction, not by careful querying
- One user can take part in several shared contexts (home, a trip, friends)
- Personal and shared features should reuse the same code
- GDPR: a user's data must be easy to find, export and delete

## Considered options

1. **Spaces:** every user gets a private personal space, and can also be a member of any number of groups. Every record belongs to exactly one space.
2. **One household per user,** with personal records flagged as private inside it.
3. **Separate models** for personal data (owned by the user) and shared data (owned by a household).

## Decision outcome

Chosen option: **Option 1, spaces**.

- A **space** is the tenant. There are two kinds:
  - **Personal space:** created automatically for each user, with that user as its only member. Personal finance (expenses and incomes) lives here.
  - **Group:** created by a user for a household, trip or friend group. Shared and split expenses live here (Phase 3).
- A **user** can belong to many spaces through a **membership** with a role: `OWNER` or `MEMBER`. The model allows more roles later.
- **Every tenant-owned table has a `space_id`**, and every query is scoped to the spaces the current user is a member of. The application enforces this centrally, not in each repository method.
- A space has its own settings, such as default currency and timezone. A user has personal settings, such as language.
- Feature modules such as the shopping list and pantry (Phases 4 and 5) are separate modules that can later be enabled for a group. They are not tied to expense splitting.

### Consequences

- Good, because personal data is isolated by the same mechanism as group data, and a "household query" can never return someone's private entries.
- Good, because the same finance code works for a personal space and a group.
- Good, because data export and deletion follow `user → memberships → spaces`.
- Bad, because every table and query must carry `space_id`. This is mitigated by a shared persistence base and tests that check isolation.
- Neutral: database-level enforcement (PostgreSQL Row-Level Security) is not used for now, because Aurora DSQL most likely does not support it (see ADR-0007). We revisit if we move to full PostgreSQL.

## More information

- Updated 2026-12-26: Phase 3 builds one kind of group, the household. Invitations and leaving are in the [Phase 3 plan](../phase-3-plan.md), and "who owes whom" is in [ADR-0017](0017-one-position-per-household-member.md).
- Updated 2026-12-27: `user → memberships → spaces` no longer reaches everything about a user. The display name of a former member stays with the household, and so do their shares ([ADR-0018](0018-household-shares-in-personal-summaries.md)). Both are found by the user's ID.
- [ADR-0018](0018-household-shares-in-personal-summaries.md) adds one exception to the space filter: users can always read their own shares of household expenses.
