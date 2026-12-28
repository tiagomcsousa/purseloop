# Phase 3: household

**Goal:** the people who live together record the expenses they share, and see what each of them still has to pay.

**Status:** complete. Phase 3 completes the MVP. It covers one kind of group, the household. Trips and friends come after go-live, see the [roadmap](roadmap.md). Everything runs on the local stack and follows the [AWS constraints](aws-constraints.md).

Each step is one pull request and works from the database to the screen. The prototype stays local.

| # | Step | Waits for |
|---|---|---|
| 1 ✅ | **Docs:** this plan, the glossary terms and the decisions | |
| 2 ✅ | **Prototype:** where the household goes on screen, the expense form with a split, and "To settle" | 1 |
| 3 ✅ | **Create a household:** its name, the owner's display name, and its place on screen | 2 |
| 4 ✅ | **Invite and join** with a link, and see the members | 3 |
| 5 ✅ | **Household expenses:** add, change and delete, split equally, with the household's own categories | 4 |
| 6 ✅ | **Household summary:** the month or year with the donut, and filtering by category | 5 |
| 7 ✅ | **Other splits:** exact amounts, percentages and the usual split | 5 |
| 8 ✅ | **To settle:** what each member still has to pay, and transfers between members | 5 |
| 9 ✅ | **Shared account:** expenses paid from it, and transfers to and from it | 8 |
| 10 ✅ | **Shares in the personal space:** in the list and in the summary | 8 |
| 11 ✅ | **Share with household:** the switch in the personal expense form, also for an expense already recorded | 7, 9, 10 |
| 12 ✅ | **Leave a household:** leave, remove a member, change the owner | 7, 9, 10 |
| 13 ✅ | **Close the household:** when its last member leaves | 12 |
| 14 ✅ | **Export:** household expenses, and shares in the personal export | 10 |

Steps 3 to 14 are the tickets [#53](https://github.com/tiagomcsousa/purseloop/issues/53) to [#64](https://github.com/tiagomcsousa/purseloop/issues/64), in the same order. The [spec](https://github.com/tiagomcsousa/purseloop/issues/52) has the user stories and how the phase is tested.

## Decided for Phase 3

### Household and members

- **A household is a space** ([ADR-0003](adr/0003-tenancy-personal-space-and-groups.md)) with its own section on screen. Other kinds of group can reuse the same model later.
- **One household per user** at a time.
- **People join with a link** that the owner shares. It works once, expires after 7 days, and only the owner can see and cancel it. Every open link is also cancelled when someone leaves, so that they need a new one to come back. The person signs in, sees which household it is, and confirms. No email is sent, so no AWS email service is needed.
- **Members have a display name,** confirmed when they create or join a household and prefilled from the sign-in when it has a name. Only members of the household see it. It has at most 50 characters, like the name of the household.
- **Creating a household again,** as its owner, updates its names instead of failing.
- **There is exactly one owner.** Only the owner renames the household, changes its default currency, invites and removes people, and turns the shared account on or off. Any member can add, change and delete any expense or transfer, and each one shows who added it. If two members change the same one, the last change wins.
- **A new member sees the whole history,** and the invitation screen says so. They have no share in earlier expenses unless someone adds them to one.

### Expenses and splits

- **A household expense has one payer:** a member, or the shared account.
- **Three ways to split:** equally (the default), by exact amounts or by percentages. Members can be left out.
- **Shares always add up to the expense.** Shares are rounded down to the cent, and what is left over goes to the payer, or to the member in the split who joined first if the payer has no share. €10 between three is €3.34 for the payer and €3.33 for each of the others.
- **The household remembers its usual split,** such as 60/40. Any member can change it. It only fills in new expenses, and goes back to equal, with a notice, when someone joins or leaves. The notice stays for everyone until any member sets the usual split or keeps it equal. It has no exact amounts, because there is no total yet.
- **An expense keeps how it was split,** not only the shares. Otherwise a 60/40 split would open again as two amounts.
- **The household has its own categories,** starting with the built-in expense categories. Any member can change them. It records no incomes.

### What is left to settle

- **Each member has one position for each currency:** what they put in, minus their shares ([ADR-0017](adr/0017-one-position-per-household-member.md)). For example, with every expense split in half:

  | What happens | Ana | Bruno |
  |---|---|---|
  | The shared account pays the rent, €800 | −€400 | −€400 |
  | Ana adds €400 to the shared account | €0 | −€400 |
  | Bruno adds €300 to the shared account | €0 | −€100 |
  | Bruno pays €100 of groceries with his own card | −€50 | −€50 |

- **Transfers, not ticks.** Members record money they move, in full or in part. Expenses are never marked as paid.
- **The app suggests who pays whom:** the shared account first when it is short, then the members who are ahead. When it has more than it needs, members who are ahead take that out.
- **The shared account is optional,** and there is one per household. The app knows what was paid from it, added and taken out, not its bank balance. It can only be turned off when nothing is left to settle, in every currency. While it is off, the expenses and transfers that used it stay in the list but cannot be changed or deleted, so that their positions stay at zero.
- **"To settle" covers all time,** not the chosen month.

| On screen | English | Portuguese |
|---|---|---|
| Section title | To settle | Por acertar |
| Between members | Bruno owes you €25 | Bruno deve-lhe 25 € |
| For the shared account | Bruno still needs to add to the shared account €25 | Bruno ainda tem de pôr na conta conjunta 25 € |
| Button | Settle up | Acertar contas |
| Nothing left | All settled | Contas acertadas |

  In Portuguese, names have no article ("Bruno", not "O Bruno"), because the app does not know a member's gender.

### On screen

This is the result of a design round with prototypes, which are not published.

- **A Personal / Household switch at the top** of the home screen, instead of tabs or a side menu. A dot on "Household" says that something is left to settle.
- **The household opens with what is left to settle:** who still has to pay and how much, then each member. Below are round buttons for an expense, settling up, categories and the export.
- **The month comes next, in a card** with the donut and the categories, then the list. Transfers are in the list with the expenses, in grey.
- **The expense form shows who paid and the split openly,** below the category. With two members, typing one part fills in the other.
- **"Settle up" starts with the suggested transfer.** The amount and the people can be changed, and it says what is left afterwards. Tapping a transfer in the list opens the same sheet, to change or delete it.
- **The household's name is in the settings,** because the switch takes its place.

### In the personal space

- **A share counts as spent,** not the amount paid. It has a household mark and opens the household expense ([ADR-0018](adr/0018-household-shares-in-personal-summaries.md)).
- **The user's own transfers appear in the list but never count.** Otherwise the same money would count twice.
- **Built-in categories are joined:** household groceries add to personal groceries. A category the household created appears under its own name, with the household mark, and cannot be chosen for a personal entry.
- **A built-in category always shows the user's own name, icon and colour,** even if the household renamed it or the user removed theirs. So a category that the household gave another meaning still counts under the original one.
- **Own transfers disappear from the personal list after leaving,** because they belong to the household. Shares stay.
- **A personal expense can be shared later.** It then moves to the household, and the other members see its full amount, place and description.
- **Members never see each other's personal entries.**

### Leaving

- **Only a member with nothing left to settle can leave or be removed,** in every currency, whether they are behind or ahead. If members agree to forget an amount, they record a transfer for it.
- **The owner first makes another member the owner.** If the owner is the only member left, leaving closes the household for good, after a warning.
- **Past summaries stay the same.** A former member keeps their shares, read-only, and cannot open the household. If the household later renames a category it created, they see the new name, but the amounts do not change.
- **The household still sees the names of former members,** so that old expenses can say who paid. They are never offered for anything new.
- **Expenses and transfers that involve a former member are locked** and cannot be deleted, so that their position stays at zero. They unlock if that person joins again.
- **Account deletion is never blocked** by an open position. It comes later, and the name becomes "former member" ([ADR-0011](adr/0011-privacy-and-observability-baseline.md)).

### Summary and export

- **The household has the same month and year summary** as the personal space, with full amounts.
- **The household can be exported too,** with the payer and each member's share, and the personal export includes the user's shares, marked as household. Transfers are in neither, so the totals match the summaries ([ADR-0016](adr/0016-export-files-made-in-the-browser.md)).

## Points to watch while building

- **Two members act at the same time.** Adding an expense for someone who is leaving must fail or make the leaving fail. Aurora DSQL only detects conflicts between writes to the same rows, so both write to the household's own row ([ADR-0019](adr/0019-checking-that-a-member-is-settled-before-they-leave.md)).
- **Joining twice at once** must not put a user in two households, or let two people use one link.
- **The invitation link is a secret.** Only a hash of it is stored, and it is never logged or sent in the path or query of a request. Neither are display names.
- **The usual split must stay equal** after someone joins and then leaves. It remembers the members it was set for and only counts while they are the same, so leaving also resets it. Otherwise the old one would come back.
- **`finance` still depends on `identity`,** never the other way round. Members and invitations belong to `identity`, so `identity` publishes an interface that `finance` implements to refuse who still has something to settle ([ADR-0019](adr/0019-checking-that-a-member-is-settled-before-they-leave.md)).
- **The access token has no name.** The browser prefills the display name from the ID token, where it may be missing.

## Left out

- Trips, friends and other groups, and more than one household per user.
- Fixed monthly transfers and expenses that repeat, such as the rent. They come with recurring items, after go-live.
- The shared account's bank balance, and more than one shared account.
- Household incomes, and expenses with several payers.
- Exchange rates ([postponed](deferred-decisions.md)).
- Invitations by email, and notifications.
