# Phase 2: personal finance

**Goal:** record expenses and incomes in the personal space, sort them by category, and see a month or a year at a glance.

The full requirements are in the [spec](https://github.com/tiagomcsousa/purseloop/issues/13). Everything runs on the local stack and follows the [AWS constraints](aws-constraints.md).

Each ticket is one pull request and works from the database to the screen. Finished tickets are marked ✅.

| Ticket | What it delivers | Waits for |
|---|---|---|
| [#14](https://github.com/tiagomcsousa/purseloop/issues/14) ✅ | **Docs:** this plan, the glossary terms and the decisions | |
| [#15](https://github.com/tiagomcsousa/purseloop/issues/15) ✅ | **Home screen:** gradient header, settings, light and dark colours | |
| [#16](https://github.com/tiagomcsousa/purseloop/issues/16) ✅ | **Starter categories**, behind the central space filter | #14, #15 |
| [#17](https://github.com/tiagomcsousa/purseloop/issues/17) ✅ | **Add an entry** and see the month's entries | #16 |
| [#18](https://github.com/tiagomcsousa/purseloop/issues/18) ✅ | **Manage categories:** create, change and archive | #17 |
| [#19](https://github.com/tiagomcsousa/purseloop/issues/19) ✅ | **Edit and delete entries** | #17, #18 |
| [#20](https://github.com/tiagomcsousa/purseloop/issues/20) ✅ | **Month summary:** donut, totals, category bars and filter | #17 |
| [#21](https://github.com/tiagomcsousa/purseloop/issues/21) ✅ | **Year view** | #20 |
| [#22](https://github.com/tiagomcsousa/purseloop/issues/22) ✅ | **Category suggestions** | #17 |
| [#23](https://github.com/tiagomcsousa/purseloop/issues/23) ✅ | **Default currency** of a space | #17, #20 |
| [#31](https://github.com/tiagomcsousa/purseloop/issues/31) ✅ | **More category icons,** in groups | #18 |
| [#28](https://github.com/tiagomcsousa/purseloop/issues/28) ✅ | **Saving again after a lost response** stores it only once | #18, #23 |

## Decided for Phase 2

- **No accounts.** Purseloop records what was spent and earned, not where the money is. The balance is only one minus the other.
- **Amounts are always positive.** For a refund, the user lowers the expense's amount or deletes it.
- **Deletion is permanent.** There is no trash or history.
- **Totals are separate for each currency:** [ADR-0014](adr/0014-separate-totals-per-currency.md).
- **Category suggestions run in the browser:** [ADR-0015](adr/0015-category-suggestions-in-the-browser.md).
- **The central space filter comes before any finance endpoint** ([ADR-0003](adr/0003-tenancy-personal-space-and-groups.md)). By default, Hibernate filters do not apply when an entity is loaded by its ID, so code and tests cover that case.
- **`finance` depends on `identity`, never the other way round.** A space's starter categories are created the first time they are needed, not at sign-in.
- **One home screen without a menu:** a gradient header with the summary, round action buttons, then the entries. This is the result of a design round with prototypes, which are not published.
- **Saving again stores nothing twice.** Each form has a save ID, so the backend recognises a repeated save. If the user changed something before trying again, the latest version wins.
- **Two places to test:** the HTTP API against real PostgreSQL, and the rendered app with a fake API.

## Improvements before Phase 3

Groups will reuse these screens, so they changed first. The export was missing from the original plan. Each row is one pull request.

| Improvement | Done |
|---|---|
| **Top of the home screen:** the month is the title and opens a calendar of months, and a settings button replaces the initials | ✅ |
| **Summary:** one donut that switches between spent, earned and balance | ✅ |
| **Entry form:** the amount first, and our own calendar | ✅ |
| **Settings:** the user on top, a list of currencies and a language switch | ✅ |
| **Export, in the API:** the list of entries can cover every period, in larger pages | ✅ |
| **Export:** a month, a year or everything as an Excel or CSV file ([ADR-0016](adr/0016-export-files-made-in-the-browser.md)) | ✅ |

## Left out

- Accounts, transfers, budgets and recurring entries.
- Groups and split expenses (Phase 3).
- Exchange rates, bank connections, and importing entries ([postponed](deferred-decisions.md)).
- Search, tags, receipts and payment methods.
- Trends, comparisons, and periods other than a month or a year.
- Subcategories, and restoring an archived category.
- Offline use.
