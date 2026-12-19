# Frontend

Angular 22 PWA (standalone, signals, zoneless) with Ionic 9 components and Transloco translations.

## Prerequisites

- Node 24.15 or later in the 24 line (see `.nvmrc`). npm comes with it.

## Commands

Run from `frontend/` in PowerShell:

| Command              | What it does                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `npm ci`             | Installs the exact versions in `package-lock.json`                  |
| `npm start`          | Starts the app on http://localhost:4200 and reloads on changes      |
| `npm test`           | Runs the unit tests once (Vitest). `npm run test:watch` keeps going |
| `npm run lint`       | ESLint with the Angular rules                                       |
| `npm run format`     | Formats everything with Prettier. CI runs `format:check`            |
| `npm run i18n:check` | Checks that all languages have the same, non-empty translation keys |
| `npm run build`      | Production build in `dist/`                                         |

The app does not call the backend yet. Sign-in and the first API call come in Phase 1, step 5.

## Translations

Texts live in `src/i18n/en.json` and `src/i18n/pt.json` ([ADR-0006](../docs/adr/0006-internationalisation-with-transloco.md)). Add every key to both files, then use it in a template:

```html
<ng-container *transloco="let t">{{ t('home.greeting') }}</ng-container>
```

- The app starts in the saved language, otherwise in the browser's. Any `pt-*` is Portuguese, and anything that is not Portuguese or English is English.
- Transloco changes texts only. To format numbers, currencies and dates, pass the `locale()` signal from `LanguageService` to the Angular pipe, as `home.html` does. Otherwise the value stays in the `en` format.

## Ionic

- Import components from `@ionic/angular` and list them in the component's `imports`.
- The app uses the iOS look on every device (`mode: 'ios'` in `app.config.ts`), so a desktop browser shows what the iPhone shows.
- Our own components use the `pl-` prefix. `ion-` is Ionic.

## PWA

The service worker exists only in production builds, so `npm start` never serves cached files. The icons and the theme colour are placeholders until there is a brand.
