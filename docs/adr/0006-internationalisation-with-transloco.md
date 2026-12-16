---
status: Accepted
date: 2026-12-15
---

# 0006. Internationalisation with Transloco

## Context and problem statement

Purseloop is available in Portuguese and English from day one. Each user chooses their language in their personal settings, and switching should not require a reload or a different build.

## Decision drivers

- PT and EN from the first screen
- Language is a per-user setting, switchable at runtime
- Simple build and deployment (one bundle)
- Correct number, currency and date formatting per locale

## Considered options

1. **Transloco** (`@jsverse/transloco`), a runtime translation library
2. **Angular built-in i18n** (`@angular/localize`), compile-time with one build per locale
3. ngx-translate

## Decision outcome

Chosen option: **Transloco**.

- Translations live in JSON files per language (`en.json`, `pt.json`), loaded lazily.
- **Default language:** the device or browser language if it is PT or EN, otherwise English. Once the user chooses a language, it is stored in their settings.
- Numbers, currencies and dates are formatted with the user's locale (Angular locale data for `pt-PT` and `en`).
- **The backend does not translate.** Errors and validation messages are returned as stable codes, for example `finance.expense.amount_negative`, and the frontend translates them.
- Code, logs and documentation stay in English.

### Consequences

- Good, because the language switches instantly and there is one build to deploy.
- Good, because the API stays language-neutral.
- Bad, because translation keys are not checked at compile time. We add a CI check that `pt.json` and `en.json` contain the same keys.

## Pros and cons of the options

### Angular built-in i18n

- Good, because it is official and pre-compiles translations.
- Bad, because it needs one build and URL per language, and switching language reloads the app.

### ngx-translate

- Neutral: similar model, but less actively developed than Transloco.

## More information

- [Transloco](https://github.com/jsverse/transloco)
