# Deferred decisions

Decisions we consciously postponed, with the trigger that should bring each one back.

| Topic | Current state | Revisit when |
|---|---|---|
| **Deployment to AWS** | Postponed on 2026-12-19. The app runs locally only. The architecture is unchanged, and code follows the [AWS constraints](aws-constraints.md). See the [go-live plan](go-live-plan.md). | When the MVP is complete (Phases 1 to 3) |
| **Google sign-in** | Email and password in local Keycloak only. Planned through Cognito (ADR-0004). | Go-live, step G5 |
| **License** | None. The public repository is "all rights reserved". | Before opening to the public or accepting contributions |
| **Privacy policy and terms of service** | Not written | Same time as the license, before a public launch |
| **Account deletion (GDPR right to erasure)** | Not implemented. The data model keeps all user data reachable from the user and their spaces, so deletion is a simple cascade. Planned approach: 30-day grace period, then hard delete; in shared groups, past entries remain attributed to "former member". | Legally required before a public launch |
| **Sign in with Apple** | Not enabled. Needs a paid Apple Developer account. | When the Apple Developer account exists (also needed for the App Store) |
| **Staging environment** | Only local for now, then local and production | Before a public launch |
| **PostgreSQL Row-Level Security** | Tenancy enforced in the application. RLS is likely unavailable in Aurora DSQL. | If we move to full PostgreSQL (Neon or RDS) |
| **Currency conversion (FX rates)** | Amounts keep their original currency | Phase 2, when totals across currencies are needed |
| **Offline sync strategy** | Not designed | Phase 4 (shopping list) |
| **Optional MFA (TOTP)** | Supported by Cognito, not enabled | When there are users beyond the two of us |
| **Public brand name** | "Purseloop" is the working name. No trademark check done. | Before a public launch |
| **Terraform** | Not used. CDK chosen. | Optional learning exercise, no trigger |
| **Where the language choice is stored** | In the browser's `localStorage`, so it does not follow the user to another device. ADR-0006 puts it in user settings. | When user settings exist in the backend (Phase 1, step 3 at the earliest) |
