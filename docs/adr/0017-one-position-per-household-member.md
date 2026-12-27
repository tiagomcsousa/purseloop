---
status: Accepted
date: 2026-12-26
---

# 0017. One position per household member

## Context and problem statement

Members of a household share expenses. Some are paid by a member, others from a shared bank account that the members fill, for example for the rent. The app must show what each person still has to pay, in a way that covers both.

Phase 2 decided that Purseloop does not track accounts, so the shared account needs a limited meaning.

## Decision drivers

- One clear answer, such as "Bruno still needs to pay €100"
- Works with or without a shared account
- No regular corrections against a bank statement
- Exact amounts for each currency (ADR-0014)

## Considered options

1. **One position per member**, covering the shared account and the other members
2. Two separate figures: what to add to the account, and what members owe each other
3. Mark each share of each expense as paid

## Decision outcome

Chosen option: **Option 1**.

- A member's **position** is the expenses they paid, plus the transfers they made, minus the transfers they received, minus their shares. Below zero, they still have to pay. Above zero, they are ahead.
- A **transfer** moves money between two members, or between a member and the shared account. It is neither an expense nor an income.
- The shared account is a payer and a side of transfers. It has no shares. What was added to it, minus what was taken out and paid from it, always equals the sum of all positions.
- Positions are calculated from expenses and transfers, not stored. Each currency has its own, and they are never combined.
- Suggested transfers fill the shared account first when it is short, then go to members who are ahead. When it has too much, members who are ahead first take that out.
- The shared account can only be turned off when nothing is left to settle. While it is off, the expenses and transfers that used it are locked: they cannot be changed or deleted, so that their positions stay at zero.

### Consequences

- Good, because an expense paid with a member's own card lowers what they must add to the account.
- Good, because a rounded or partial transfer needs no special case.
- Good, because without a shared account the same rule gives plain "who owes whom".
- Bad, because the app cannot say whether one particular expense was paid back.
- Bad, because money that was in the account before is unknown, so the app may ask for more than the account needs.

## Pros and cons of the options

### Two separate figures

- Good, because each figure matches one real transfer.
- Bad, because a member can owe the account and be owed by another member at once, and has to combine the two.

### Mark each share as paid

- Good, because every expense has a clear status.
- Bad, because people pay round amounts that match no set of expenses.

## More information

Fixed monthly transfers may come with recurring items, after go-live. They would plan transfers, not change this rule.

Updated 2026-12-27: added what happens when the shared account has too much, and the lock while it is off.
