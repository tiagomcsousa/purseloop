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
| **Currency conversion (FX rates)** | Not converted. Totals are separate for each currency (ADR-0014). | When someone regularly needs one total across currencies, or balances in a group mix currencies (Phase 3) |
| **Restoring an archived category** | Not possible. The user creates a new one. | When someone archives one by mistake and needs it back |
| **Saving again after a lost response** | If an entry or a category is saved but the response never arrives, saving again creates a second one. Planned approach: the browser creates the ID once per form, and the API returns the existing record when that ID was already saved. | [#28](https://github.com/tiagomcsousa/purseloop/issues/28), right after [#23](https://github.com/tiagomcsousa/purseloop/issues/23), for entries and categories together |
| **Offline sync strategy** | Not designed | Phase 4 (shopping list) |
| **Optional MFA (TOTP)** | Supported by Cognito, not enabled | When there are users beyond the two of us |
| **Public brand name** | "Purseloop" is the working name. No trademark check done. | Before a public launch |
| **Space timezone** | Not stored. "Today" is the date on the user's device. ADR-0003 and ADR-0005 make it a space setting. | Recurring items, when the server must know what "today" is in a space |
| **Terraform** | Not used. CDK chosen. | Optional learning exercise, no trigger |
| **Where the language choice is stored** | In the browser's `localStorage`, so it does not follow the user to another device. ADR-0006 puts it in user settings. | When user settings exist in the backend. Phase 1 did not need any. |
