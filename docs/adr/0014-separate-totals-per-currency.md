---
status: Accepted
date: 2026-12-20
---

# 0014. Separate totals per currency

## Context and problem statement

Entries in one space can have different currencies (ADR-0005). The month and year summaries need totals, and ADR-0005 left open how totals across currencies work.

## Decision drivers

- Totals must be exact and easy to explain
- Most entries are in one currency. Others are rare, for example on a trip
- No new external service or cost for the MVP

## Considered options

1. **One total per currency**, without conversion
2. Convert everything to the space's default currency with daily exchange rates
3. Let the user type an exchange rate for each foreign entry

## Decision outcome

Chosen option: **Option 1**, because it is always correct and needs no exchange rates.

- A summary has one spent and one earned total for each currency in the period. Amounts in different currencies are never added together.
- Charts and category shares show the space's default currency. Totals in other currencies are listed next to it.
- Changing the default currency changes what is shown first. It never changes an entry.

### Consequences

- Good, because every total can be checked against its entries.
- Good, because conversion can be added later from the original amounts.
- Bad, because a user with many currencies has no single figure for a month.

## Pros and cons of the options

### Daily exchange rates

- Good, because there is one total.
- Bad, because it needs a rate provider, stored rates and rules for missing days, and the total never matches the bank's own rate.

### A rate typed by the user

- Good, because it can match the bank statement.
- Bad, because it makes adding an entry slower.

## More information

Conversion is in [deferred decisions](../deferred-decisions.md).
