# Backend

Spring Boot 4.2 modular monolith (Spring Modulith) on Java 25, built with Gradle (Kotlin DSL). Base package: `io.github.tiagomcsousa.purseloop`.

## Prerequisites

- JDK 25 (Temurin). Gradle itself comes with the wrapper, so no global install is needed.
- Docker Desktop running, for the local stack and for the tests.

## Commands

Run from `backend/` in PowerShell:

| Command | What it does |
|---|---|
| `.\gradlew.bat bootRun` | Starts `../compose.yaml` (PostgreSQL and Keycloak) if needed, then the app on http://localhost:8080 |
| `.\gradlew.bat bootTestRun` | Starts the app against a throwaway Testcontainers PostgreSQL, ignoring `compose.yaml` |
| `.\gradlew.bat build` | Formatting check, tests and the jar. This is what CI runs. |
| `.\gradlew.bat spotlessApply` | Formats the code (palantir-java-format) |
| `docker compose down` | Stops the local stack (run from the repo root). Add `-v` to also delete the local database. |

To start or restart the backend and frontend together, use `.\dev.ps1` from the repo root, see the [README](../README.md#running-locally).

Health check: http://localhost:8080/actuator/health

## Local stack

`bootRun` uses Spring Boot's Docker Compose support. It starts the containers in `compose.yaml` and waits until they are healthy. It also points the datasource at the PostgreSQL container, so there is no datasource configuration for local runs. When the app stops, the containers keep running, so the next start only checks them (a few seconds).

| Service | Address | Login |
|---|---|---|
| PostgreSQL 16 | `localhost:5432`, database `purseloop` | `purseloop` / `purseloop` |
| Keycloak | http://localhost:8081 (admin console at `/admin`) | `admin` / `admin` |

Keycloak imports the `purseloop` realm from [`docker/keycloak/purseloop-realm.json`](../docker/keycloak/purseloop-realm.json) every time its container is created. It has no volume, so `docker compose up -d --force-recreate keycloak` resets it to the committed file.

| Test user | Email | Password | `sub` (fixed) |
|---|---|---|---|
| `ana` | `ana@example.test` | `purseloop` | `9da33b23-574e-41a2-a2f6-3b225f5b95ce` |
| `bruno` | `bruno@example.test` | `purseloop` | `d0bdf2ae-6ab6-45f7-bff3-43f7c83dc41d` |

Two users exist so that space isolation (ADR-0003) can be tested. These values are local placeholders, not secrets: see "Local test data" in [CLAUDE.md](../CLAUDE.md).

After a change to the realm file, recreate the Keycloak container with the command above. `bootTestRun` starts only PostgreSQL, so signing in also needs `docker compose up -d keycloak` from the repo root.

## Modules

Each direct subpackage of the base package is a module ([ADR-0012](../docs/adr/0012-domain-driven-design.md)). Types in the module's own package are its public API, and everything under `internal` is hidden from other modules.

| Module | Contents |
|---|---|
| `identity` | Users, sign-in identities, spaces and memberships, households with their members and invitations, and the API's security. Other modules use `CurrentUser` to get the user's ID and the spaces they can access, `Households` to get the members of a household and to refuse anyone but its owner, `HouseholdDeparture` to refuse that a member leaves and to clean up when the household closes ([ADR-0019](../docs/adr/0019-checking-that-a-member-is-settled-before-they-leave.md)), and `SpaceOwned` or, for a user's own shares, `UserOwned` as the base class of their entities. |
| `finance` | Categories and entries of a space. The starter categories are created the first time they are needed. A household only has expenses, each with a payer and a split, and remembers its usual split and whether it has a shared account. Its expenses and transfers give each member's position, which is calculated and never stored ([ADR-0017](../docs/adr/0017-one-position-per-household-member.md)). The personal list and summary also read the user's shares of household expenses ([ADR-0018](../docs/adr/0018-household-shares-in-personal-summaries.md)). |
| `shared` | `RetryingTransactions`, which every write goes through ([ADR-0013](../docs/adr/0013-persistence-with-jpa-on-aurora-dsql.md)), `Money` ([ADR-0005](../docs/adr/0005-money-and-time-representation.md)), `Text`, which cleans what a user typed, and the exceptions that become 400 and 404 answers with a code |

### Space isolation

Every entity owned by a space extends `SpaceOwned` ([ADR-0003](../docs/adr/0003-tenancy-personal-space-and-groups.md)). Hibernate then limits every query and every load by ID to the current user's spaces. **Native SQL is not filtered**, so do not use it for these tables. `OwnShare`, below, is the only exception.

`HouseholdMember` is an exception, like `Membership`: it decides which household a user is in, so its queries are limited to the user's ID instead. The list of members is limited to the space in the URL. So are the names of former members (`former_member`), which belong to the household's `Space`. Only current members can read them.

`Invitation` is another one: whoever opens the link is not in the household yet. It is found by the hash of its secret, or by the space in the URL for the owner.

The shares of a household expense (`entry_share`) are read through their entry, and the members of a usual split (`usual_split_member`) through that split. Both are filtered. A user's own shares can also be read through `OwnShare`:

**A user can always read their own shares,** also after they left the household ([ADR-0018](../docs/adr/0018-household-shares-in-personal-summaries.md)). This is the only second rule. `OwnShare` extends `UserOwned`, and Hibernate limits every query and load by ID to the current user's ID. The entity is read-only and has only the amount of the share, the date, the category, the counterparty and the description of the expense, and the IDs needed to open it. Never add the full amount, the payer, who added it or other shares. Opening the expense goes through the space filter, so a former member cannot.

`OwnShare` is mapped to a native subselect over `entry_share`, `entry` and `category`. The space filter does not apply inside it, so the user filter around it is its only protection. The subselect must always select `user_id`, because that filter needs it.

URLs of space data start with `/api/spaces/{spaceId}`. A space the user cannot access gives the same 404 as one that does not exist. A user can have several spaces, so queries also use the space from the URL. A personal entry that moves to the household is one exception, see [API](#api). The user's own transfers in the personal list are the other: they belong to the household, so that query is limited to the user and to the space filter. They disappear when the user leaves.

## API

Every endpoint except the health check needs an access token. Errors are Problem Details with a stable `code` for the frontend to translate.

| Endpoint | What it does |
|---|---|
| `GET /api/me` | Returns the user's ID and spaces, each with its default currency. A household also has its `name` and the user's `displayName` in it. The first call creates the user and their personal space. |
| `POST /api/households` | Creates the user's household, which starts with the default currency of their personal space. A user has at most one, so sending it again changes the names of the one they own. |
| `PUT /api/spaces/{spaceId}/name` | Renames a household. Only for its owner. |
| `PUT /api/spaces/{spaceId}/display-name` | Changes the name that the members of a household see for the user |
| `GET /api/spaces/{spaceId}/members` | Returns the `userId`, `displayName` and `role` of each member of a household, in the order they joined |
| `GET /api/spaces/{spaceId}/former-members` | Returns the `userId` and `displayName` of everyone who left the household, for old expenses. Someone who joins again is no longer in it. |
| `DELETE /api/spaces/{spaceId}/members/{userId}` | Leaves the household, or removes another member, see below. Only the owner can remove others. The last member also needs `?closeHousehold=true`. |
| `PUT /api/spaces/{spaceId}/owner` | Makes the member with this `userId` the owner instead. Only for the owner. |
| `GET /api/spaces/{spaceId}/invitations` | Returns the invitations that can still be used, without their secrets. Only for the owner. |
| `POST /api/spaces/{spaceId}/invitations` | Creates an invitation that works once and for 7 days. Its `secret` is only in this answer. Only for the owner. |
| `DELETE /api/spaces/{spaceId}/invitations/{id}` | Cancels an invitation. Only for the owner. |
| `POST /api/invitations/preview` | Returns the `householdName` for a `secret`, if the user can join. Changes nothing. It is a `POST` because the secret must not be in a path or query, which end up in logs. |
| `POST /api/invitations/join` | Joins the household of a `secret` with a `displayName`. Sending it again after joining only changes the display name. |
| `PUT /api/spaces/{spaceId}/default-currency` | Changes the currency that new entries start with. Only for owners. |
| `GET /api/spaces/{spaceId}/categories` | Returns the categories for expenses and incomes, archived ones too. A starter category without a `name` shows the translation of its `starterKey`. |
| `POST /api/spaces/{spaceId}/categories` | Creates a category. Needs a `saveId`, see below. |
| `PUT /api/spaces/{spaceId}/categories/{id}` | Changes the name, icon and colour |
| `DELETE /api/spaces/{spaceId}/categories/{id}` | Archives a category. Existing entries keep it, new ones cannot use it. |
| `GET /api/spaces/{spaceId}/entries?period=2026-12` | Returns the entries of a period, or all of them without a `period`, newest first. A household's `transfers` are next to its `entries`, in the same order and pages, except when `categoryId` is used. In a personal space, these are the `transfers` that the user made or received, and `shares` has their shares of household expenses, see below. A page has 50 of them all together, or up to 500 with `size`. Pass `nextCursor` as `cursor` to get the next page, and `categoryId` to see one category. |
| `GET /api/spaces/{spaceId}/entries/{id}` | Returns one entry, for example the expense of a share |
| `GET /api/spaces/{spaceId}/summary?period=2026-12` | Returns spent and earned for each currency, and the total of each category and currency: expenses, then incomes, largest first. In a personal space, the user's shares count as spent. |
| `POST /api/spaces/{spaceId}/entries` | Adds an entry. Needs a `saveId`, see below. With a `personalEntryId`, that personal entry moves to this household. |
| `PUT /api/spaces/{spaceId}/entries/{id}` | Changes an entry. All fields are replaced, and the last change wins. |
| `DELETE /api/spaces/{spaceId}/entries/{id}` | Deletes an entry for good |
| `GET /api/spaces/{spaceId}/usual-split` | Returns the split that new expenses of a household start with, see below |
| `PUT /api/spaces/{spaceId}/usual-split` | Sets it. For any member. The last change wins. |
| `GET /api/spaces/{spaceId}/shared-account` | Returns whether a household has a shared account, as `enabled` |
| `PUT /api/spaces/{spaceId}/shared-account` | Turns it on or off, see below. Only for the owner. |
| `GET /api/spaces/{spaceId}/positions` | Returns what is left to settle in a household, see below |
| `POST /api/spaces/{spaceId}/transfers` | Records a transfer between two members, or between a member and the shared account. Needs a `saveId`, see below. |
| `PUT /api/spaces/{spaceId}/transfers/{id}` | Changes a transfer. For any member. The last change wins. |
| `DELETE /api/spaces/{spaceId}/transfers/{id}` | Deletes a transfer for good. For any member. |
| `GET /api/spaces/{spaceId}/counterparties` | Returns the 500 most recent counterparties for each kind, with the category last used ([ADR-0015](../docs/adr/0015-category-suggestions-in-the-browser.md)) |

**In a household,** an entry also needs a `split`, and a `payerId` or `"paidFromSharedAccount": true`:

| Method | Sent as |
|---|---|
| `EQUAL` | `{"method": "EQUAL", "memberIds": [...]}` |
| `EXACT` | `{"method": "EXACT", "shares": [{"memberId": ..., "amount": "7.50"}, ...]}`, adding up to the amount of the entry |
| `PERCENTAGE` | `{"method": "PERCENTAGE", "shares": [{"memberId": ..., "percentage": "60"}, ...]}`, adding up to 100, with up to two decimals |

Whoever has zero is left out. The answer also has `addedBy`, and `split.shares` with the `amount` of each member, and their `percentage` if the split has them. The backend calculates equal shares and percentages: they are rounded down, and what is left over goes to the payer, or to the member in the split who joined first. The payer and everyone in the split must be members. Incomes and income categories are refused. In a personal space, `payerId`, `split` and `addedBy` are `null`, and `paidFromSharedAccount` is `false`.

**Sharing a personal expense** that is already recorded moves it to the household: `POST /api/spaces/{spaceId}/entries` with the details of the household expense and the `personalEntryId`. One transaction adds the expense and deletes the personal entry, so it is never in both places or in neither. Sending it again with the same `saveId` changes the household expense. If that was deleted in the meantime, the answer is `finance.entry.not_found`, and it does not come back. The entry is found through the space filter, without a space in the URL, and must be in a personal space.

**Leaving a household** needs a position of zero in every currency. There is always exactly one owner, so they first make someone else the owner. A former member keeps their shares in the personal space. If the household later renames a category it created, they see its new name. When someone leaves, the invitations that can still be used are cancelled, because they may have one of the links. They need a new one to come back.

**Closing a household** is what happens when its last member leaves. They must send `closeHousehold=true`, so that nobody closes it without knowing. Otherwise the answer is `identity.household.last_member`. While there are other members, the flag changes nothing. Without members, nobody can open the household or invite anyone, so it cannot be opened again. Its invitations, its transfers and the names of its former members are deleted, but its expenses and categories stay for the shares that people still see. `finance` deletes the transfers in batches, because of the [row limit](../docs/aws-constraints.md#database-aurora-dsql). The first batch is in the transaction that closes the household, so with fewer than 1,000 transfers it is all or nothing. If a later batch fails, the transfers left over stay stored. Nobody can read them, and nothing deletes them yet.

An expense or a transfer is `locked` while its payer, one of its sides or someone with a share is no longer a member. It cannot be changed or deleted, so that their position stays at zero. Who added it does not matter. It unlocks when they join again.

Every departure, change of owner and new invitation, and every change to an expense, a transfer or the usual split of a household, also updates the row of its `Space`. Write such changes only with the members from `Households.memberIdsForChange`, which does this and refuses a user who has just left. Otherwise someone could leave while an expense is recorded for them. Inside `identity`, use `Space.pinMembers`.

**The usual split** is sent like the split of an entry, but not by exact amounts. It also needs `householdMemberIds`: every member the user saw, in the split or not. It only counts while the household has exactly these members. After someone joins or leaves, the answer is an equal split with `wasReset: true`, until a member sets it again. This way `identity` does not have to tell `finance` who joined, and someone who joins at the same moment is never left out unnoticed. Leaving also resets it for good, so that it does not come back when someone joins and then leaves.

**The shared account** can be the payer of an expense or one side of a transfer. The flag `paidFromSharedAccount`, `fromSharedAccount` or `toSharedAccount` then takes the place of the person's ID, which is `null` in answers. An ID and its flag together are refused, and so is a missing ID without the flag. The account never has a share, so it has no position: what was added to it, minus what was taken out and paid from it, is the sum of all positions.

It can only be turned off when every position is zero, in every currency. While it is off, nothing can be recorded with it, and the expenses and transfers that used it cannot be changed or deleted. Every write that involves the account also updates its row, because Aurora DSQL only detects conflicts between writes to the same rows. So it cannot be turned off while someone records something with it.

**What is left to settle** covers all time, with one item for each currency that is not settled. An empty list means that everything is. Each item has the `positions` of all members, in the order they joined, and the `suggestedTransfers` that bring them to zero. First, whoever is furthest behind fills the shared account when it is short, or whoever is furthest ahead takes out what it has too much. Then whoever is furthest behind pays whoever is furthest ahead. So there are never more transfers than members. A transfer has a `fromId`, a `toId`, `fromSharedAccount`, `toSharedAccount`, an `amount`, a `currency` and a `date`. It never counts in a summary.

**Shares in the personal space** have the `entryId` and `spaceId` of the expense, the `amount` of the share, its `currency`, `date`, `counterparty` and `description`, and a category. A share rounded down to zero is left out. A built-in category of the household is joined with the user's own one that has the same starter key, in the list, in the summary and as a filter: `categoryId` is the user's own, whatever the household renamed it to and also if the user archived theirs. A category that the household created keeps its ID and has its `name`, `icon` and `colour` in `householdCategory`, because it is not in the user's own `categories`. Its ID also works as a filter, but not for a personal entry.

Amounts are decimal strings, so JavaScript never rounds them. A `period` is a month (`2026-12`) or a year (`2026`).

A `saveId` is a UUID that the client makes once per form. Sending it again changes what was already saved in that space to the latest details, instead of storing it twice. So a client can safely try again when no response arrived. An invitation has none, because its secret cannot be returned a second time: trying again makes another one, and the owner can cancel the first.

| Status | Code | Meaning |
|---|---|---|
| 400 | `finance.entry.*`, `finance.category.*`, `finance.transfer.*`, `finance.shared_account.*`, `finance.usual_split.exact_amounts`, `finance.period.invalid`, `finance.save_id.invalid`, `identity.household.name_*`, `identity.household.display_name_*`, `money.*` | The request breaks a rule, for example `finance.entry.amount_not_positive` |
| 400 | `finance.shared_account.off` | The shared account is off, so nothing that uses it, or used it, can be saved or deleted |
| 400 | `finance.shared_account.not_settled` | The shared account cannot be turned off, because something is left to settle |
| 400 | `finance.member.not_settled` | The member cannot leave or be removed, because they have something to settle |
| 400 | `finance.entry.locked`, `finance.transfer.locked` | It involves a former member, so it cannot be changed or deleted |
| 400 | `identity.household.owner_cannot_leave` | The owner must first make someone else the owner |
| 400 | `identity.household.last_member` | The last member leaves without `closeHousehold=true`, which would close the household |
| 400 | `identity.household.owner_missing` | A change of owner needs a `userId` |
| 401 | `identity.token.invalid` | The token is missing, expired or not meant for this API |
| 403 | `identity.user.not_provisioned` | The token is valid, but `GET /api/me` has not been called yet |
| 403 | `identity.space.owner_only` | Only an owner of the space can do this |
| 404 | `identity.space.not_found` | The space does not exist, or the user cannot access it |
| 404 | `identity.household.not_found` | The space is not a household |
| 404 | `identity.household.member_not_found` | The household has no such member |
| 404 | `identity.invitation.not_found` | There is no such invitation |
| 404 | `finance.usual_split.not_in_household` | The space is not a household, so it has no usual split |
| 404 | `finance.shared_account.not_in_household` | The space is not a household, so it has no shared account |
| 404 | `finance.transfer.not_in_household` | The space is not a household, so it has no transfers and nothing to settle |
| 404 | `finance.category.not_found`, `finance.entry.not_found`, `finance.transfer.not_found` | The space has no such category, entry or transfer |
| 409 | `identity.invitation.already_member`, `identity.invitation.other_household` | The user is already in this household, or in another one |
| 410 | `identity.invitation.used`, `identity.invitation.cancelled`, `identity.invitation.expired` | The invitation no longer works |

## Migrations

They live in `src/main/resources/db/migration` and must also run on Aurora DSQL, see [AWS constraints](../docs/aws-constraints.md). Put one DDL statement in each file, and write indexes as `CREATE INDEX ${indexAsync} ...`.

## Tests

Tests of the API use `@IntegrationTest` and `TestApi`, which signs up users and calls the API as them.

- `ModularityTests`: Spring Modulith treats each direct subpackage of the base package as a module, and fails the build if a module uses another module's internals or if modules depend on each other in a cycle.
- `NamingTests`: every `@Service` class is named `SomethingService`.
- `MigrationTests`: finds migrations that PostgreSQL accepts but Aurora DSQL rejects, for example two statements in one file or an index without `${indexAsync}`.
- `ApplicationIntegrationTests`: starts the whole app against `postgres:16` in Testcontainers and checks health and Flyway. It adds a test-only migration from `src/test/resources/db/testmigration`.
- `IdentityIntegrationTests`: sign-in, space isolation and token checks, with tokens signed by a small test issuer.
- `CategoryIntegrationTests`, `CounterpartyIntegrationTests`, `EntryIntegrationTests` and `SummaryIntegrationTests`: the API of the `finance` module.
- `HouseholdExpenseIntegrationTests`: household expenses and their shares, also changed in parallel, the household's categories and summary, and that former members and other users have no access.
- `SettlingIntegrationTests`: positions, suggested transfers, transfers and their place in the list, also saved and deleted in parallel, and who has access.
- `SharedAccountIntegrationTests`: turning the shared account on and off, also while something is recorded with it, its expenses and transfers, what they do to the positions and suggested transfers, and who has access.
- `MovedExpenseIntegrationTests`: moving a personal expense to the household, also twice at once or while it is changed or someone leaves, and who can do it.
- `PersonalShareIntegrationTests`: shares and own transfers in the personal list and summary, joined categories, pages, and what former members and others can see.
- `UsualSplitIntegrationTests`: the usual split, also set in parallel, going back to equal when someone joins or leaves, and who can use it.
- `DepartureIntegrationTests`: that nobody leaves with something to settle, also while something is recorded, changed or deleted, what is locked afterwards, joining again, and what closing a household keeps and deletes.
- `SpaceFilterIntegrationTests`: the space filter and the rule for own shares, each on its own, through test-only endpoints that check neither the space nor the user.
- `HouseholdIntegrationTests`: creating and changing a household, also in parallel, who can see and change it, and that its names are never logged.
- `MembershipIntegrationTests`: leaving, removing a member and changing the owner, also two at once or while an invitation is made or used, who can do what, the invitations that this cancels, the names of former members, and closing the household, also while someone joins.
- `InvitationIntegrationTests`: inviting, joining and listing the members, two people or two links at once, who can do what, and that secrets are neither stored nor logged.
- `SpaceSettingsIntegrationTests`: the default currency of a space.
- `KeycloakTokenTests`: tokens from a real Keycloak running the committed realm. Its copy of the realm also allows password sign-in, which the committed file does not.
- `RetryingTransactionsTests`: retries, using real PostgreSQL conflicts.
