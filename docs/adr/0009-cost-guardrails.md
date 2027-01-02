---
status: Accepted
date: 2026-12-15
---

# 0009. Cost guardrails

## Context and problem statement

Purseloop is a personal project with a budget close to zero, and at most €7/month. An unexpected AWS bill, from a bug, a bot or a misconfiguration, is the main risk to avoid. AWS has no true hard spending cap, so several protections are layered.

## Decision drivers

- No surprise spending
- Defined in code, so the guardrails cannot be forgotten
- Prefer taking the app offline over accumulating cost

## Decision outcome

These guardrails are **mandatory** and are deployed before any application resource (`GuardrailsStack`, ADR-0008).

1. **Alerts:** AWS Budgets email alerts at $1 and $3 (actual and forecast), plus AWS Cost Anomaly Detection.
2. **Kill switch:** when spending crosses a hard threshold ($5/month), an automated action sets the backend Lambda's reserved concurrency to 0 and notifies by email. The app goes offline and stops costing money until it is manually re-enabled.
3. **Caps:**
   - API Gateway throttling (rate and burst limits sized for a handful of users);
   - reserved concurrency limit on the backend Lambda;
   - a maximum Lambda memory and timeout.
4. **Known cost traps are not allowed** unless a new ADR justifies them: NAT gateways, load balancers, public IPv4 addresses, customer-managed KMS keys, Secrets Manager (we use SSM Parameter Store standard instead), provisioned database capacity, and log groups without retention.
5. **Log retention:** 14 days on every CloudWatch log group.
6. **Separate account:** Purseloop has its own AWS account, in the owner's organization, so the budgets and the kill switch cover the whole account and nothing else.
7. **Tagging:** every resource is tagged `project=purseloop`, so cost can be filtered.

### Consequences

- Good, because a runaway cost is detected in hours and stopped automatically.
- Bad, because the kill switch can take the app offline. That is an acceptable trade-off for a personal app.
- Bad, because billing data lags by a few hours, so the switch is a backstop, not an instant cap. The gap between it and the €7 maximum is the margin for that. Throttling and concurrency limits are the first line of defence.

## More information

- Updated 2027-01-02: lower thresholds (the kill switch was at €10) and a separate account.
- The thresholds are in US dollars, the currency AWS bills in.
- The kill switch acts once a month: a budget sends each actual alert only once per period. After starting the app again in the same month, only the budget's emails that were not sent yet and the anomaly alerts are left.
