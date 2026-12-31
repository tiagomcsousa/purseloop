---
status: Accepted
date: 2026-12-19
---

# 0012. Domain-driven design in a modular monolith

## Context and problem statement

The backend is a modular monolith, but nothing says how to draw module boundaries or where business rules go. The first module sets the example for all others.

## Decision drivers

- Business rules (splitting expenses, "who owes whom", memberships) are easy to find and test
- Modules stay independent
- Little ceremony for two developers and a small product

## Considered options

1. **Domain-driven design, matched to each module's complexity**
2. Full tactical DDD everywhere, with separate domain and persistence models
3. Layered architecture with services and plain data entities

## Decision outcome

Chosen option: **Option 1**.

- **Each module is a bounded context** with its own model. Shared terms are defined in the [glossary](../../GLOSSARY.md).
- **Aggregates, value objects and domain events** are used where there are real rules. Simple CRUD stays simple.
- **An aggregate is also the JPA entity.** It has no public setters, and its methods protect its rules.
- **Aggregates refer to each other by ID**, and a transaction normally changes one aggregate.
- **Layout:** a module's public API is in its own package. The rest is in `internal/domain` (aggregates and repository interfaces), `internal/application` (use cases and transactions) and `internal/web`. Spring Modulith checks the boundaries.
- **Dependencies point inwards:** `web` uses `application` and `domain`, `application` uses `domain`, and `domain` uses neither. Only services use repositories. A large layer is split by topic, without cycles. Tests check this. It is the part of Clean Architecture we follow: the domain still has JPA annotations, because of the decision above.

**Six actions are exceptions** and save several aggregates in one transaction. For the first three, events would add a half-created state plus an event table and a way to resend.

- **First sign-in** creates a `User` and their personal `Space`. A user without a personal space is never valid.
- **Creating a household** creates its `Space` and its first `HouseholdMember`. A household without a named member is never valid. Creating it again changes the names of both, also in one transaction.
- **Joining a household** uses its `Invitation`, and adds the user to its `Space` and as a `HouseholdMember`. A used invitation without its new member, or the other way round, is never valid.
- **Recording, changing or deleting something with the shared account** also updates the `SharedAccount`. It can only be turned off when nothing is left to settle, and Aurora DSQL only detects conflicts between writes to the same rows. Without the common row, someone could turn it off while an expense paid from it is added.
- **Leaving a household, or removing a member,** changes its `Space`, deletes the `HouseholdMember`, cancels each open `Invitation` and resets the `UsualSplit`. Someone who is only half gone, a link that lets them back in, or an old split that comes back, is never valid. When the last member leaves, it deletes every `Invitation` and up to 1,000 `Transfer`s instead, because a closed household keeps neither ([ADR-0018](0018-household-shares-in-personal-summaries.md)).
- **Changing an expense, a transfer or the usual split of a household, or inviting someone to it,** also updates its `Space`, for the same reason as with the shared account: nobody may leave while something is recorded for them, or while a link is made ([ADR-0019](0019-checking-that-a-member-is-settled-before-they-leave.md)).

### Consequences

- Good, because rules live in the model and can be tested without the web layer.
- Good, because one class per concept keeps JPA's change tracking and avoids mapping code.
- Bad, because JPA annotations appear in the domain model.
- Bad, because "real rules" is a judgement call, made when each module is planned.

## More information

- Updated 2026-12-26: creating a household is the second exception, and joining one is the third.
- Updated 2026-12-27: recording something with the shared account is the fourth exception, leaving a household is the fifth, and changing something of a household is the sixth.
- Updated 2026-12-31: added the direction of dependencies between layers, and topics.
- jMolecules can check DDD rules automatically. We can add it when there are enough modules to justify it.
