# Frontend

Angular 22 PWA (standalone, signals, zoneless) with Ionic 9 components and Transloco translations.

## Prerequisites

- Node 24.15 or later in the 24 line (see `.nvmrc`). npm comes with it.

## Commands

Run from `frontend/` in PowerShell:

| Command               | What it does                                                                  |
| --------------------- | ----------------------------------------------------------------------------- |
| `npm ci`              | Installs the exact versions in `package-lock.json`                            |
| `npm start`           | Starts the app on http://localhost:4200 and reloads on changes                |
| `npm test`            | Runs the unit tests once (Vitest). `npm run test:watch` keeps going           |
| `npm run lint`        | ESLint with the Angular rules                                                 |
| `npm run format`      | Formats everything with Prettier. CI runs `format:check`                      |
| `npm run i18n:check`  | Checks that all languages have the same, non-empty translation keys           |
| `npm run e2e`         | Uses entries, a household and the export on the real backend, in Chrome       |
| `npm run screenshots` | Pictures of every screen in `screenshots/`: phone and desktop, light and dark |
| `npm run build`       | Production build in `dist/`                                                   |

`npm start` needs the backend and Keycloak for anything beyond the welcome page. Start them first, see [backend/README.md](../backend/README.md), which also lists the test users. The dev server passes `/api` on to the backend on port 8080 (`proxy.conf.json`).

To start or restart both together, use `.\dev.ps1` from the repo root, see the [README](../README.md#running-locally).

## Sign-in

Authorization Code with PKCE, through `angular-auth-oidc-client` ([ADR-0004](../docs/adr/0004-authentication-with-oidc.md)). The issuer, client ID and scopes are in `src/environments/environment.ts`.

- `AuthService` is the only code that knows how sign-in and sign-out work. Everything else uses its signals.
- Call the API with relative URLs (`/api/...`). The interceptor adds the access token to those calls only. When the API answers 401, it renews the token and repeats the call once.
- Each refresh token works once, so tabs take turns to renew, and a tab first checks whether another one has just done it.
- If the provider rejects the renewal, the user returns to the welcome page with a message. If the network, backend or provider is down, they stay signed in, and the screen must offer "Try again".
- Never set the library's `logLevel` to `Debug`: it prints tokens.
- Sign-in works on `http://localhost:4200` only, so it cannot be tested on a real phone yet. Elsewhere, PKCE needs HTTPS and Keycloak rejects the address.

## Home screen

`src/app/home/` holds the main screen after sign-in. The only other one is for an [invitation](#invitations). There is no menu. A switch at the top (`SectionSwitch`) chooses between the personal space and the household, and `Section` (`src/app/space/`) remembers which one is shown.

- `CurrentSpace` (`src/app/space/`) gets `/api/me` from `MeStore`, and knows and changes the user's personal space and household. Anything can inject it. `shown` is the one on screen. The entries, categories, suggestions and default currency are those of that space, and `url(path)` builds its API addresses. So switching loads them again, and an answer that arrives after a switch must not change the data of the other space.
- `HomePage` shows whether the space is loading or failed to load. `HomeHeader` is the gradient header: the switch, the settings button, the period as the title (`PeriodPicker`) and the round buttons (`RoundButton`). `Summary` is inside its grid, above the buttons. For a household, `PeriodPicker` and `Summary` are in a card above the list instead, because its header has what is left to settle and the members. The entries are below the header. When the round buttons scroll off screen, a floating "+" takes their place.
- Everything else opens over the home screen with `Sheets.open(titleKey, load, options)` (`src/app/ui/sheets.ts`): a bottom sheet on a phone, a dialog on desktop, or a panel on the right with `sidePanel: true`. `inputs` sets the component's inputs. `load` imports the component when it is first needed, `titleKey` names the dialog for screen readers, and `Sheets.close()` closes it. Wait for it before opening another one. One sheet can be open at a time, and it closes when the user leaves the screen. With a mouse, the field inside `.pl-focus-first` gets the focus. A sheet's component scrolls itself and needs the class `ion-content-scroll-host`, otherwise Ionic closes the sheet when the user scrolls back up.
- `SettingsSheet` (`src/app/settings/`) has the user's name and initials, the default currency of each space, the names, the usual split and the shared account of the household, the language and sign-out. Only an owner can change the currency or the household's name, or turn the shared account on or off. The other members only see the shared account while it is on. `CurrencyList`, `NameEditor` and `UsualSplitEditor` take its place in the same sheet. It also opens while the space is loading or failed to load.
- `src/app/household/` has what the household side shows: `HouseholdIntro` and `HouseholdForm` for a user without one, and `HouseholdMembers` in the header for the others, inside `ToSettle` (see [Finance](#finance)). `HouseholdStore` loads the members and the former ones, and creates and cancels invitations. `nameOf(userId)` also knows former members, but only `shownMembers` may be offered for something new. `isOwner` follows the list of members, not `/api/me`, so that the owner on screen and what the user can do always agree. `MembersSheet` shows the members, `MemberActions` for leaving, removing and changing the owner, and, to the owner, the invitations. When the only member leaves, `MemberActions` warns that this closes the household for good. Its expenses use the same list and form as the personal entries, see [Finance](#finance).

- `Membership` (`src/app/household/`) sends a departure or a change of owner. After a failure it checks what the backend says now, because the answer may only have been lost. `leave(mayClose)` tells the backend whether the user was warned that the household closes. If they were not and are now alone in it, the backend refuses. After leaving, it shows the personal space. It does the same when the user was removed by someone else: `noLongerMemberInterceptor` notices it on any call, and `EntryList` when the user comes back to the app. With the personal space on screen, only a sheet opened with `ofHousehold: true` then closes, so that an unsaved personal entry is not lost.

- `src/app/ui/` has the shared parts: `SheetHeader` (title and close button), `LoadState` (loading, or a message with "Try again". With `waiting`, also while an old value is loaded again), `Confirmation` (asks before something that cannot be undone), `Toasts` (short messages) and `plVisibility` (says when an element scrolls in or out of view).

## Invitations

`src/app/invitation/` has the page for a link such as `/invitation#<secret>`. Browsers never send the part after `#`, so the secret is in no server log.

- `invitationGuard` moves the secret from the address to `PendingInvitation`, so that it does not stay in the browser's history. `PendingInvitation` keeps it in `sessionStorage` until the user answers or closes the tab.
- The sign-in provider always sends the browser back to `/`. `noInvitationGuard` then leads to the invitation that is waiting.
- `InvitationPage` shows the household, and only "Join" changes something. The secret is sent in request bodies only.

## Finance

`src/app/finance/` holds the categories and entries.

- `CategoryStore` loads the categories of the current space when something first needs them. It also creates, changes and archives them. `ofKind(kind)` gives the ones to offer, and `find(id)` also finds archived ones, because old entries keep them. `ofShare(share)` gives the category of a share. A category that the household created is never in the personal ones: shares and the summary bring its name, icon and colour, and `SummaryStore.category(id)` finds it.
- `CategoriesSheet` shows the categories, and `CategoryEditor` takes its place in the same sheet.
- `categoryName(category, t)` gives the name to show: the user's own, or the translation of the starter key. `CategoryIcon` shows the icon on the category's colour, and `--size` changes its size. It adds a small house to what comes from the household.
- The API sends colours and icons as keys. Colours are `--pl-category-*` in `src/styles.scss`, and icons are in `category-icons.ts`, in the groups the editor shows. To add an icon, add its key there and to the backend's `CategoryIcon`, and its name in both languages. `own-icons.ts` has the ones Ionicons lacks. Removing a key needs a migration, because categories may use it.

- `SelectedPeriod` is the month or year that the home screen shows, on both sides of the switch. `PeriodPicker` shows it as the title, which opens a small calendar of months. When the user returns to the app in a new month, it moves there, unless they had chosen another period.
- `EntryStore` loads the entries of that period page by page. It also saves additions, changes and deletions. Everything that changes an entry goes through it. Its `changes` signal goes up after each saved change, and when a user with a household comes back to the app, on both sides of the switch, because other members may have changed something. It is for parts that must load again. They use `reloadAfterChanges`, because `reload()` does nothing while a resource is loading. It also says when the answer after the last change has arrived.
- `SummaryStore` loads the totals of that period, and again after each change. The donut, tabs and bars show the default currency of the space. Totals in other currencies are listed beside it and never added to it ([ADR-0014](../docs/adr/0014-separate-totals-per-currency.md)).
- `Summary` has one donut that shows what was spent, earned, or the balance of the two. Below it are the category bars, or earned and spent side by side. `Donut` only draws the parts it gets. The header is dark in both themes, so its category colours come from the `pl-dark-categories` class. A household has no incomes, so its `Summary` shows only what was spent, in full amounts, and follows the theme like the card it is on.
- `CategoryFilter` is the category chosen in the donut or the bars. It limits the entries, and is cleared when the period has nothing in that category, or when the donut switches to another figure.
- `EntryForms` opens the entry form or `SettleSheet` from anywhere. `EntryForm` is made of small parts: `AmountField`, `CounterpartyField`, `CategoryPicker` and `DateField`. "Other" in `DateField` opens `DayCalendar` over the fields. It is our own calendar, and also works with the arrow, Home, End and Page keys. The description of an entry is called "Note" on screen. With an `entry` it changes or deletes that entry.
- For a household, `EntryForm` also shows `SplitFields`: who paid (`MemberPicker`), and how the expense is split. It loads the members again when it opens and cannot save before they arrive, because someone it does not know would lose their share. A new expense also waits for the usual split.
- In the personal space, `EntryForm` offers "Share with household" for expenses. It then shows `SplitFields` and the household's categories, from a second injector with `HOUSEHOLD_SIDE`, and saves to the household. `CategoryStore.matching` finds the household's category for the personal one: the same built-in one, or one with the same name. A recorded expense moves, because the form sends its ID as `personalEntryId`. When the answer for a new expense was lost (`FormSaving.mayBeStored`), the switch stays as it is, because trying again in the other space would store it twice.
- `SplitDraft` is a split while the user edits it, and `SplitEditor` shows it. The expense form and `UsualSplitEditor` both use them. `splitByWeight` (`amount.ts`) only shows the shares while typing. The backend calculates the real ones.
- `UsualSplitStore` loads and sets the usual split. `UsualSplitEditor` opens in the settings, or on its own from `UsualSplitNotice`, which tells the members that it went back to equal because someone joined or left.
- `SharedAccountStore` knows whether the household has a shared account, and turns it on and off. In the forms, a payer or a side of a transfer that is `null` is the shared account, and the stores send the flags of the API. `MemberPicker` offers it while it is on, and for an old record that used it.
- `SettlingStore` loads what is left to settle, on both sides of the switch because of the dot on "Household", and saves every change to a transfer. It loads again after each change in `EntryStore`, and tells it about its own. `EntryStore.rows` has the transfers between the entries, and in the personal space the user's own transfers and shares.
- `ShareRow` shows the user's share of a household expense in the personal space. Tapping it opens `HouseholdExpenseSheet`, which loads the expense and shows `EntryForm`, or `LockedRecord`. It provides `HOUSEHOLD_SIDE`, so that everything in the form uses the household while the personal space stays on screen. A share of a household that the user has left cannot be opened.
- `ToSettle` is the top of the household: who still has to pay, then each member's position. `headlineOf` (`settling.ts`) chooses the words. They name the shared account when it is the only one short. We never know its bank balance, so no text may sound as if we did.
- `SettleSheet` records, changes or deletes a transfer. It loads the positions again when it opens and waits for them, because another member may have just recorded the suggested transfer. It starts with a suggestion from the backend, and `withTransfer` only shows what is left while the user types.
- `LockedRecord` shows an expense or a transfer that involves a former member. It is read-only and says why. `EntryForms` opens it in the place of the form.
- `FormSaving` sends what `EntryForm` and `SettleSheet` save or delete, and shows the result. It loads the members again when someone in the form has left.
- `EntryForm`, `SettleSheet` and `CategoryEditor` make a save ID when they open, and send it each time they try to save something new. This is how the backend stores it once, even if a response was lost. A new kind of record needs the same. An invitation is the exception, see the [backend README](../backend/README.md#api).
- `CategorySuggester` suggests a category for a counterparty: the one last used with that name (`CounterpartyStore`), then the built-in list in `common-counterparties.ts` ([ADR-0015](../docs/adr/0015-category-suggestions-in-the-browser.md)). Add a shop or word there only if it rarely means something else. Never send what the user types before they save.
- `ExportSheet` saves the entries of the space on screen, for a month, a year or everything as an Excel or CSV file, made in the browser by `xlsx.ts` and `csv.ts` ([ADR-0016](../docs/adr/0016-export-files-made-in-the-browser.md)). It ignores `CategoryFilter`. A personal file also has the user's shares, and a household file has the payer and a column for each person's share. Transfers are in neither, so the totals match the summary. For a household, it loads the members, the former members and the categories again after the entries, because someone may have just joined or left. `distinctNames` keeps people with the same name apart. "Former member" is only for someone whose name is not known. `saveFile` (`src/app/ui/`) opens the share menu on a phone and downloads the file elsewhere.
- **Amounts stay text** from the field to the API. Use `parseAmount`, `formatAmount`, `subtract` and `sum` (`amount.ts`), and never turn one into a number, because that would round it. Only shares and bar lengths may be numbers.
- **Calendar dates are text too.** Use the functions in `calendar.ts`. "Today" is the date on the user's device.
- `errorKey(error)` turns a failed save into a message. A new error code in the backend that a user can cause needs an entry there and in both translation files.

## Tests

Tests run the whole app with a fake sign-in provider and a fake API, and check what the user sees. `AppHarness` (`src/testing/`) starts the app, answers API calls, and clicks and types by label. jsdom has no layout, so tests say what scrolls into view with `scrollTo` and `scrollPast`. Add a spec file for each feature.

- **Waiting:** use the methods of `AppHarness` (`shows`, `sheetShows`, `sheetCloses`, `call`, `request`, `answer`), and `waitFor` from `wait-for.ts` for anything else. The lint forbids `vi.waitFor`, because it stops after a second, which is too short on a busy computer. `sheetShows` also waits until the sheet is open. When a test finds a sheet in another way, call `sheetOpens` before using it. `chooseLanguage` waits for the translation.
- **Shared data:** a household, its members, its categories and an empty page of entries are in `household-data.ts`. Keep what matters to a test in its own file.

Two more tests run in the installed Chrome with Playwright (`e2e/`). Both need Docker and start what they need. The smoke test also needs JDK 25. They use the app on port 4200 if it already runs.

- **`npm run e2e`** is the smoke test. It proves that the app and the backend agree on the API, which the fake API cannot. The backend runs on port 8090 with a database that is thrown away, so your own data is safe. CI runs it.
- **`npm run screenshots`** opens every screen with made-up answers, and fails when something is wider than its screen or the browser reports an error. Look at the pictures after each change to the UI, because the tests in jsdom have no layout. Add new screens to `screenshots.e2e.ts`.

## Screen sizes

Every screen must work on a phone and in a desktop browser. Design for the iPhone first. Wide layouts start at 992 px.

## Translations

Texts live in `src/i18n/en.json` and `src/i18n/pt.json` ([ADR-0006](../docs/adr/0006-internationalisation-with-transloco.md)). Add every key to both files, then use it in a template:

```html
<ng-container *transloco="let t">{{ t('welcome.signIn') }}</ng-container>
```

- The app starts in the saved language, otherwise in the browser's. Any `pt-*` is Portuguese, and anything that is not Portuguese or English is English.
- Values such as names are put into a text once and never searched for placeholders (`SinglePassTranspiler`), because users type them. So a translation cannot contain the key of another one.
- Transloco changes texts only. To format numbers, currencies and dates, pass the `locale()` signal from `LanguageService` to the Angular pipe. Otherwise the value stays in the `en` format.

## Ionic

- Import components from `@ionic/angular` and list them in the component's `imports`.
- The app uses the iOS look on every device (`mode: 'ios'` in `app.config.ts`), so a desktop browser shows what the iPhone shows.
- Our own components use the `pl-` prefix. `ion-` is Ionic.

## Brand

- **Colours:** set once in `src/styles.scss`, first light, then dark. The app follows the device (`prefers-color-scheme`). Use the variables (`--ion-color-primary`, `--ion-background-color`, `--pl-color-*`), not fixed colours, and check both.
- **Petrol** `#1d4e5f` is Ionic's `primary`, and the lighter `#7cc4d8` replaces it in dark. It is also in `index.html` and `manifest.webmanifest`.
- **Apricot** (`--pl-color-accent`) is hard to read on white, so use it only as a background, with `--pl-color-accent-text` on top.
- **Income green** (`--pl-color-income`, with `--pl-color-income-text` on top) marks incomes: the round button, the balance and the entry form. The form does this by replacing the accent colours, so its parts only use the accent.
- **The header** looks the same in light and dark, so its colours are fixed in `home-header.scss`. The coloured top of a sheet does too: use the `pl-hero` class from `src/styles.scss`, as the entry form and the settings do.
- **Reduced motion:** Ionic's animations are off when the device asks for it (`app.config.ts`). Our own CSS animations need a `prefers-reduced-motion` rule.
- **Icon:** `public/icons/icon.svg` is the source: a pocket, and a coin shaped like a loop. After changing it, export the PNGs again at 32, 180 (`apple-touch-icon.png`), 192 and 512 px. Keep the coin within the central 80%, because Android crops the icon to a circle.

## PWA

The service worker exists only in production builds, so `npm start` never serves cached files.
