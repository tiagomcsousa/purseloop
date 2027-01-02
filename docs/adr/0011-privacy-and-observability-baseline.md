---
status: Accepted
date: 2026-12-15
---

# 0011. Privacy and observability baseline

## Context and problem statement

Purseloop stores personal financial data, which falls under GDPR. Users need to be able to get their data out, and logs and monitoring must not become a privacy leak or a cost problem.

## Decision drivers

- GDPR by design: data minimisation, portability and erasure
- No third parties receiving user data unnecessarily
- Enough visibility to debug production
- Near-zero cost

## Decision outcome

### Privacy

- **Data residency:** all data stays in the EU (`eu-west-1`). The only copy outside AWS is the owner's monthly backup, encrypted and kept in the EU (ADR-0007).
- **Data export (right to portability):** a "download my data" action produces a JSON file of everything the user owns, plus CSV for transactions.
- **Account deletion (right to erasure):** the feature is postponed, but the data model already supports it. User data is reachable from `user → memberships → spaces` (ADR-0003), or by the user's ID in the households they left, so deletion is a cascade. Planned behaviour: 30-day grace period, then hard delete. In shared groups, the user's past entries remain and are attributed to "former member". Until then, the household still sees the display name of someone who left, so that old expenses can say who paid. It must exist before a public launch.
- **No analytics or tracking:** no third-party trackers or advertising SDKs, so no cookie banner is needed. Only strictly necessary storage (authentication tokens, preferences).
- **Privacy policy and terms of service** are written before a public launch (see deferred decisions).

### Observability

- **CloudWatch only** (logs, metrics, alarms), within the free tier where possible.
- **Structured JSON logs** with a request or correlation ID.
- **Never log personal data:** no emails, names, amounts, descriptions or tokens. Only identifiers (user ID, space ID, entity ID).
- **Retention:** 14 days on all log groups (ADR-0009).
- **Alarms:** Lambda errors and throttles, and API 5xx rate, sent by email.

### Consequences

- Good, because the privacy posture is simple to explain and cheap to run.
- Good, because export exists early, and deletion is a matter of implementation, not redesign.
- Bad, because 14-day logs limit investigation of older issues. That is acceptable at this scale.
