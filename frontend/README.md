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

## Where things are

`src/app/` is grouped by feature, not by technical type, so there are no `components/`, `services/` or `utils/` folders. Start with the topic.

| Folder        | What is in it                                              |
| ------------- | ---------------------------------------------------------- |
| `auth/`       | Sign-in, route guards and the access token                 |
| `language/`   | The language on screen and its translations                |
| `space/`      | The space on screen and the current user                   |
| `ui/`         | Generic parts that know nothing about a feature            |
| `welcome/`    | The page before sign-in                                    |
| `home/`       | The main screen                                            |
| `invitation/` | The page for an invitation link                            |
| `household/`  | The household, its members and leaving it                  |
| `settings/`   | The settings sheet                                         |
| `finance/`    | Everything about money, split by topic because it is large |

| Folder in `finance/` | What is in it                                                 |
| -------------------- | ------------------------------------------------------------- |
| `entries/`           | Expenses and incomes: the form, the list, counterparties      |
| `categories/`        | Choosing, managing and suggesting categories, and their icons |
| `splits/`            | How a household expense is split, and the usual split         |
| `settling/`          | What is left to settle, and transfers                         |
| `summary/`           | The totals of a period                                        |
| `export/`            | The export sheet and its CSV and XLSX files                   |
| `dates/`             | Calendar dates and periods, and the fields to choose them     |
| `amounts/`           | Amounts and currencies, and the field to type an amount       |
| `shared/`            | What several of these topics use                              |

- **A component has its own folder** with its `.ts`, `.scss` and `.html`, unless a short template is in the `.ts`. Everything else, such as a service or a function, is a file directly in the feature or topic. `welcome/` holds only one component, so it is that component's folder.
- **Names say what a file is:** `*-store.ts` loads and saves data, `*-sheet.ts` opens as a sheet, and `*-field.ts` and `*-picker.ts` are form controls.
- **Tests** cover a feature, not one component, so they are in the feature or topic.
- Code that one topic uses stays there. It moves to `finance/shared/` when several need it, or to `ui/` when it is generic. Split another feature by topic only when it gets too large to scan.

## Sign-in

Authorization Code with PKCE, through `angular-auth-oidc-client` ([ADR-0004](../docs/adr/0004-authentication-with-oidc.md)). The issuer, client ID and scopes are in `src/environments/environment.ts`.

- Only `AuthService` may know how sign-in and sign-out work. Everything else uses its signals.
- Call the API with relative URLs (`/api/...`). The interceptor adds the access token to those calls only.
- Each refresh token works once, so renew only through `AuthService`. A second renewal with a used token would end the session in every tab.
- When the network, backend or provider is down, the user stays signed in, so the screen must offer "Try again".
- Never set the library's `logLevel` to `Debug`: it prints tokens.
- Sign-in works on `http://localhost:4200` only, so it cannot be tested on a real phone yet. Elsewhere, PKCE needs HTTPS and Keycloak rejects the address.

## Home screen

After sign-in there is one main screen, `src/app/home/`, and one for an [invitation](#invitations). There is no menu. A switch at the top chooses between the personal space and the household, and everything else opens over the home screen as a sheet.

- `CurrentSpace` (`src/app/space/`) knows the space on screen. Build API addresses for its data with `url(path)`, so that switching loads the data again. An answer that arrives after a switch must not change the data of the other space.
- Open sheets with `Sheets.open` (`src/app/ui/sheets.ts`). Only one can be open at a time, so wait for `Sheets.close()` before opening another one.
- A sheet's component scrolls itself and needs the class `ion-content-scroll-host`, otherwise Ionic closes the sheet when the user scrolls back up.
- Open a sheet about the household with `ofHousehold: true`. When the user was removed from it with the personal space on screen, only such a sheet closes, so that an unsaved personal entry is not lost.
- The settings must also open while the space is loading or failed to load.
- `HouseholdStore.nameOf(userId)` also knows former members, but only `shownMembers` may be offered for something new. To know whether the user owns the household, use `isOwner` and not the role in `/api/me`, so that the owner on screen and what the user can do always agree.
- `src/app/ui/` has the shared parts, such as `LoadState`, `Confirmation` and `Toasts`. A form saves through `Saving`, or `FormSaving` for one in a sheet of its own in `finance`. Provide one for each form.
- Nothing the user entered is lost without asking. A form in a sheet calls `Saving.protect` and says whether it has changes, usually with `changesIn`. The sheet then asks before it closes, and stays open while the form saves. Only the app itself closes a sheet without asking, with `Sheets.close()`, for example when the session ends. Use `pl-save-button`, which shows that it is saving.
- Calls to our API give up after 20 seconds (`time-limit-interceptor.ts`), so that a form that saves never stays open for good.

## Invitations

`src/app/invitation/` has the page for a link such as `/invitation#<secret>`. Browsers never send the part after `#`, so the secret is in no server log. Send it in request bodies only. It moves from the address to `sessionStorage` at once, so that it does not stay in the browser's history.

## Finance

`src/app/finance/` holds the categories, the entries and what is left to settle.

- **Amounts stay text** from the field to the API. Use `parseAmount`, `formatAmount`, `subtract` and `sum` (`amounts/amount.ts`), and never turn one into a number, because that would round it. Only shares of a total and bar lengths may be numbers.
- **Calendar dates are text too.** Use the functions in `dates/calendar.ts`. "Today" is the date on the user's device.
- **Currencies are never added together** ([ADR-0014](../docs/adr/0014-separate-totals-per-currency.md)).
- **Saving twice:** the forms for entries, transfers and categories make a save ID when they open, and send it each time they try to save something new. This is how the backend stores it once, even if a response was lost. A new kind of record needs the same. An invitation is the exception, see the [backend README](../backend/README.md#api).
- **Errors:** a new error code in the backend that a user can cause needs an entry in `error-message.ts` (`src/app/ui/`) and in both translation files.
- Every change to an entry goes through `EntryStore`, and every change to a transfer through `SettlingStore`. What is calculated from them loads again when `EntryStore.changes` goes up. It also goes up after a failure, because the change may be stored although the answer was lost. Use `reloadAfterChanges` for that, because `reload()` does nothing while a resource is loading.
- `CategoryStore` loads the categories again after a failed change, for the same reason. A form must keep what the user chose meanwhile.
- Offer the categories of `CategoryStore.ofKind`. `find` also finds archived ones, because old entries keep them. A category that the household created is never in the personal ones: use `ofShare` or `SummaryStore.category`.
- The API sends colours and icons as keys. Colours are `--pl-category-*` in `src/styles.scss`, and icons are in `categories/icon-catalogue.ts`, in the groups the editor shows. To add an icon, add its key there and to the backend's `CategoryIcon`, and its name in both languages. `own-icons.ts` has the ones Ionicons lacks. Removing a key needs a migration, because categories may use it.
- `splitByWeight` (`amount.ts`) only shows the shares while the user types. The backend calculates the real ones, and both must round in the same way.
- In the forms, a payer or a side of a transfer that is `null` is the shared account. The API also needs the flag, such as `paidFromSharedAccount`.
- We never know the bank balance of the shared account, so no text may sound as if we did.
- A form can change the household while the personal space is on screen. Whatever it uses that depends on the shown space, also indirectly, must then come from `HOUSEHOLD_SIDE` and be in that list, or the form silently uses the personal space. `EntryStore` is not in it, so pass it the URL with the right space.
- When the answer for a new expense was lost, the form must not switch to the other space, because trying again there would store it twice.
- Category suggestions come from earlier entries, then from the list in `categories/common-counterparties.ts` ([ADR-0015](../docs/adr/0015-category-suggestions-in-the-browser.md)). Add a shop or word there only if it rarely means something else. Never send what the user types before they save.
- The browser makes the export files ([ADR-0016](../docs/adr/0016-export-files-made-in-the-browser.md)). Their totals must match the summary. The export ignores the category chosen in the summary.
- The description of an entry is called "Note" on screen.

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

- Values such as names are put into a text once and never searched for placeholders (`SinglePassTranspiler`), because users type them. So a translation cannot contain the key of another one.
- Transloco changes texts only. Format amounts and dates with the functions in `amount.ts` and `calendar.ts`, and pass them `locale()` from `LanguageService`. An Angular pipe without it stays in the `en` format.

## Ionic

- Import components from `@ionic/angular` and list them in the component's `imports`.
- The app uses the iOS look on every device (`mode: 'ios'` in `app.config.ts`), so a desktop browser shows what the iPhone shows.

## Brand

- **Colours:** set once in `src/styles.scss`, first light, then dark. The app follows the device (`prefers-color-scheme`). Use the variables (`--ion-color-primary`, `--ion-background-color`, `--pl-color-*`), not fixed colours, and check both.
- **Petrol** `#1d4e5f` is Ionic's `primary`, and the lighter `#7cc4d8` replaces it in dark. It is also in `index.html` and `manifest.webmanifest`.
- **Apricot** (`--pl-color-accent`) is hard to read on white, so use it only as a background, with `--pl-color-accent-text` on top.
- **Income green** (`--pl-color-income`, with `--pl-color-income-text` on top) marks incomes. For an income, the entry form replaces the accent colours with it, so its parts must only use the accent.
- **The header** looks the same in light and dark, so its colours are fixed in `home-header.scss`. The coloured top of a sheet does too: use the `pl-hero` class from `src/styles.scss`, as the entry form and the settings do. Category colours on the header need the `pl-dark-categories` class.
- **Reduced motion:** Ionic's animations are off when the device asks for it (`app.config.ts`). Our own CSS animations need a `prefers-reduced-motion` rule.
- **Icon:** `public/icons/icon.svg` is the source: a pocket, and a coin shaped like a loop. After changing it, export the PNGs again at 32, 180 (`apple-touch-icon.png`), 192 and 512 px. Keep the coin within the central 80%, because Android crops the icon to a circle.

## PWA

The service worker exists only in production builds, so `npm start` never serves cached files.
