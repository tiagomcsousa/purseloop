---
status: Accepted
date: 2026-12-27
---

# 0019. Checking that a member is settled before they leave

## Context and problem statement

A member can only leave a household, or be removed, when their position is zero in every currency. Members belong to `identity`, and positions belong to `finance`. `finance` depends on `identity`, so `identity` cannot ask it. An expense or a transfer can also be recorded for someone at the moment they leave.

## Decision drivers

- `finance` depends on `identity`, never the other way round (ADR-0012)
- The rules of membership are in one module
- Nobody can leave with an open position, also when two members act at the same time
- Aurora DSQL only detects conflicts between writes to the same rows

## Considered options

1. **An interface in the public API of `identity`** that `finance` implements
2. An endpoint for leaving in `finance`, which calls `identity`
3. An application event that a listener in `finance` can refuse

## Decision outcome

Chosen option: **Option 1**, `HouseholdDeparture`.

- `identity` calls every implementation before a membership ends, in the same transaction. An exception keeps the member in the household.
- `finance` refuses while the member has something to settle. Otherwise it resets the usual split.
- `identity` also cancels the household's open invitations when someone leaves, because they may have one of the links.
- When the last member leaves, the household closes ([ADR-0018](0018-household-shares-in-personal-summaries.md)). `identity` then deletes the invitations and the names of former members, which nobody can read any more, and asks every implementation to delete what only the members needed. `finance` deletes the transfers.
- **The household's `Space` is the common row.** Leaving, removing a member, changing the owner and making an invitation write to it. So does every change to an expense, a transfer or the usual split of the household, through `Households.memberIdsForChange`. Of two changes at the same time, one is tried again and sees the result of the other.

### Consequences

- Good, because the compiler and Spring Modulith see the rule, and the dependency keeps its direction.
- Good, because a later module can add its own check without a change in `identity`.
- Bad, because an invitation meant for someone else is cancelled too, and the owner must make a new one.
- Bad, because all changes in one household now conflict with each other, not only those that involve who leaves. They are tried again up to five times, which is enough for the few people of a household.

## Pros and cons of the options

### Leave through `finance`

- Good, because no interface is needed.
- Bad, because part of the rules of membership would be in `finance`, and another module with a check of its own would not fit.

### An event that can be refused

- Good, because `identity` would not know that anyone checks.
- Bad, because the rule is hidden: an event says that something happened, and nobody expects a listener to stop it.
