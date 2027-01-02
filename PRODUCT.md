# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: any household.** People who live together and share the expenses of a home, whether or not they have a shared account. Each of them also tracks their own money. They may never have seen Purseloop before, so first-time clarity and onboarding matter as much as daily speed.

Their main jobs:

- Record an expense or an income, often on a phone.
- See what was spent and earned in a month or a year, and on what.
- Split a household expense, and see who still has to pay.

Someone can also use only the personal space, without a household.

**Secondary: people who look at the project as portfolio work.** They never come before the people who use it.

## Product Purpose

Purseloop is one app for personal finances and the shared expenses of a home. It succeeds when each member knows where their own money went, and the household agrees on who still has to pay, without a spreadsheet or a second app.

## Positioning

**Private and shared in one.** Personal finances stay private, and a member's share of each household expense counts in their own totals automatically, whoever paid it. An expense tracker does not know what is shared, and a bill-splitting app does not know the rest of a person's money.

## Operating Context

- **Devices:** designed for the iPhone first, and every screen also works in a desktop browser. It is delivered as a PWA.
- **Languages:** Portuguese and English. Every text exists in both.
- **Money moves elsewhere.** People pay through their bank, then record the transfer here.
- **Joining a household:** the owner shares a link that works once and expires after 7 days. No email is sent.
- **Export:** entries can be exported to Excel or CSV.
- **Status:** the MVP (Phases 1 to 3) is complete and runs only locally. Importing entries comes next, then go-live. See the [roadmap](docs/roadmap.md).

## Capabilities and Constraints

**What it does today:** sign-in, a personal space, expenses and incomes with categories, totals for a month or a year, a household with members and invitations, splits (equally, by amounts or by percentages), a usual split, a shared account, transfers, what is left to settle, and export.

**What the interface must respect:**

- **Terms** come from the [glossary](GLOSSARY.md), including the words it says to avoid. "Balance" is earned minus spent, never what people owe each other. That is "To settle".
- **Purseloop moves no money** and does not know any bank balance, including the shared account's. No text may sound as if it did.
- **Currencies are never added together.** Totals are separate for each one ([ADR-0014](docs/adr/0014-separate-totals-per-currency.md)).
- **Privacy:** members of a household never see each other's personal entries. Personal data is never logged ([ADR-0011](docs/adr/0011-privacy-and-observability-baseline.md)).
- **A user is in at most one household,** and it has exactly one owner. A new member sees its whole history.
- **Incomes are personal.** A household has none.
- **Technology:** Angular with Ionic components, in the iOS look on every device. What is built must also fit the [AWS constraints](docs/aws-constraints.md).

**Not available yet:** importing entries, budgets, recurring items, groups for trips and friends, the shopping list and the pantry. Do not show them as if they existed.

**Undecided:** see [deferred decisions](docs/deferred-decisions.md), among them the public brand name, the license, the privacy policy and terms, and account deletion.

## Brand Commitments

- **Name:** Purseloop, a working name. No trademark check was done.
- **Icon:** `frontend/public/icons/icon.svg`, a pocket with a coin shaped like a loop.
- **Existing identity:** the app already has one, described under "Brand" in the [frontend README](frontend/README.md#brand). Refine it, and replace it only when a redesign is asked for.
- **Voice in the current texts:** plain, short and calm. Errors say what happened and what to do next. Confirmations say what will be kept and what will be lost. Portuguese is European Portuguese and addresses the user formally.

## Evidence on Hand

- **Pictures of every screen,** in light and dark, on phone and desktop: run `npm run screenshots` in `frontend/`. The data in them is made up.
- **Texts:** `frontend/src/i18n/en.json` and `frontend/src/i18n/pt.json`.
- **Nothing else exists.** There are no testimonials, user numbers, press, pricing or public launch. Do not invent any.

## Product Principles

1. **Clear the first time, quick every time.** A new member understands a screen without help, and someone who uses it every day is not slowed down by explanations.
2. **Private unless shared.** It is always clear which space is on screen and who can see what is being recorded.
3. **Say who still has to pay.** In the household, that answer comes before the details behind it.
4. **Claim only what we know.** Purseloop shows what people recorded, and never suggests that it knows a bank balance or moved money.
5. **Nothing is lost silently.** When something fails or cannot be undone, the user knows what happened to their data.

## Accessibility & Inclusion

- **Standard:** WCAG 2.2 level AA, in light and dark. This is the target for design work. The app has not been audited against it yet.
- Every control has a name for screen readers and works with the keyboard ([coding standards](CODING_STANDARDS.md)).
- Animations respect the device's reduced motion setting.
