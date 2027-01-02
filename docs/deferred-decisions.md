# Deferred decisions

Decisions we consciously postponed, with the trigger that should bring each one back.

| Topic | Current state | Revisit when |
|---|---|---|
| **Google sign-in** | Email and password only, at go-live too. Planned through Cognito. It must not open sign-up by accident (ADR-0004). | After go-live, or when sign-up opens to the public |
| **Public sign-up** | Closed: only an administrator creates accounts (ADR-0004) | Public launch, after the privacy policy, the terms and account deletion exist |
| **Custom domain** | None at go-live, only the free CloudFront address. Changing it later means installing the PWA and signing in again. | When the public name is decided |
| **License** | None. The public repository is "all rights reserved". | Before opening to the public or accepting contributions |
| **Privacy policy and terms of service** | Not written | Same time as the license, before a public launch |
| **Account deletion (GDPR right to erasure)** | Not implemented. The data model keeps all user data reachable from the user and their spaces, or by the user's ID in the households they left (their display name in `former_member`, and their shares), so deletion is a cascade. Planned approach: 30-day grace period, then hard delete; in shared groups, past entries remain attributed to "former member". | Legally required before a public launch |
| **Sign in with Apple** | Not enabled. Needs a paid Apple Developer account. | When the Apple Developer account exists (also needed for the App Store) |
| **Staging environment** | Only local for now, then local and production, with a second DSQL cluster to check migrations (ADR-0010) | Before a public launch |
| **PostgreSQL Row-Level Security** | Tenancy enforced in the application. RLS is likely unavailable in Aurora DSQL. | If we move to full PostgreSQL (Neon or RDS) |
| **Currency conversion (FX rates)** | Not converted. Totals are separate for each currency (ADR-0014). | When someone regularly needs one total across currencies, or a household regularly has something to settle in more than one |
| **Restoring an archived category** | Not possible. The user creates a new one. | When someone archives one by mistake and needs it back |
| **Importing entries** | Not possible. It needs a check for duplicates, a way to undo a whole import, and a decision on which files it reads: our own, bank statements or both. It would share the Export button. | After go-live, starting with a prototype. Real use shows which files it must read. |
| **Other groups** (trips, friends) | Only households. The model allows other kinds of group (ADR-0003). | After go-live |
| **More than one household per user** | One at a time. The model allows more. | When someone lives in two homes, or with other groups |
| **More than one shared account** | One per household, without its bank balance (ADR-0017) | When a household regularly pays from two |
| **Household incomes** | Not possible. Incomes are personal. | When a household receives money that belongs to everyone, such as a tax refund |
| **Offline sync strategy** | Not designed | Phase 4 (shopping list) |
| **Optional MFA (TOTP)** | Supported by Cognito, not enabled | When there are users beyond the two of us |
| **Public brand name** | "Purseloop" is the working name. No trademark check done. | Before a public launch |
| **Space timezone** | Not stored. "Today" is the date on the user's device. ADR-0003 and ADR-0005 make it a space setting. | Recurring items, when the server must know what "today" is in a space |
| **Terraform** | Not used. CDK chosen. | Optional learning exercise, no trigger |
| **Where the language choice is stored** | In the browser's `localStorage`, so it does not follow the user to another device. ADR-0006 puts it in user settings. | When user settings exist in the backend. Phase 1 did not need any. |
