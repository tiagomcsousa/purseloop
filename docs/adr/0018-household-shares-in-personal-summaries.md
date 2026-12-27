---
status: Accepted
date: 2026-12-26
---

# 0018. Household shares in personal summaries

## Context and problem statement

A household expense belongs to the household's space (ADR-0003), but each member's share must count in their personal summary. The summary must stay the same after they leave, when they can no longer open the household.

## Decision drivers

- Each expense is stored once, so that copies cannot disagree
- Nobody reads or writes another person's personal space
- Past summaries do not change when someone leaves
- At most 3,000 modified rows per transaction on Aurora DSQL

## Considered options

1. **Read shares where they are**, and let each user always read their own
2. Copy each share into the member's personal space and keep the copy up to date
3. Read shares while the user is a member, and copy them when they leave

## Decision outcome

Chosen option: **Option 1**.

- The personal list and summary combine the user's personal entries with their own shares.
- A user can always read **their own shares**, with the date, category, place and description of the expense. This is a second central access rule next to the space filter, limited to the current user's ID and read-only. It never gives access to the whole expense, other shares, names or transfers.
- Expenses and transfers that involve a former member are locked, so what that person sees does not change.
- When the last member leaves, the household is **closed**: nobody can open it, and its invitations and transfers are deleted. Its expenses are kept only for the shares people still see in their personal space.

### Consequences

- Good, because a corrected expense is correct everywhere at once.
- Good, because leaving moves no data, and joining again cannot count a share twice.
- Bad, because the space filter is no longer the only way to reach data. Isolation tests must cover the second rule.
- Bad, because a closed household still has stored data. Account deletion must also remove the expenses of closed households that nobody needs any more.
- Bad, because a mistake in a locked expense can no longer be corrected.

## Pros and cons of the options

### Copy each share

- Good, because personal queries stay as they are.
- Bad, because one member's change would write into other people's personal spaces.

### Copy when leaving

- Good, because a closed household could be deleted completely.
- Bad, because a long history needs several transactions, and leaving could stop halfway.
- Bad, because the copies must be removed again if the person joins the same household later.

## More information

How the categories of a household are joined with the user's own is in the [Phase 3 plan](../phase-3-plan.md#in-the-personal-space). The rule itself is described under [space isolation](../../backend/README.md#space-isolation).
