---
status: Accepted
date: 2026-12-20
---

# 0015. Category suggestions in the browser

## Context and problem statement

Every entry needs a category. Choosing one each time is slow, and the same shop nearly always has the same category. Purseloop should suggest one while the user types the counterparty.

## Decision drivers

- Instant while typing, also on a slow connection
- Personal data stays in Purseloop and out of logs (ADR-0011)
- The user understands why a category was suggested
- No added running cost (ADR-0009)

## Considered options

1. **Rules in the browser**, from the user's history and a built-in list
2. The same rules in the backend, called while the user types
3. An AI service

## Decision outcome

Chosen option: **Option 1**.

- The backend returns the space's most recent counterparties, at most 500 for each kind of entry, with the category last used for each.
- The browser suggests, in this order: the category last used with that counterparty, a match in a built-in list of common Portuguese and English shops and words, or nothing.
- Names are compared without accents, case or extra spaces.
- The built-in list points to the keys of starter categories, so it still works after the user renames them.
- The user's own choice always wins, and becomes the next suggestion.

### Consequences

- Good, because a suggestion appears at once, and typed text never appears in a URL, which could end up in a log.
- Good, because each suggestion has a simple explanation.
- Bad, because the built-in list ships with the app and needs a release to change.
- Bad, because unknown shops get no suggestion the first time.

## Pros and cons of the options

### Rules in the backend

- Good, because another client could reuse them.
- Bad, because it adds a request for each pause in typing.

### An AI service

- Good, because it could recognise any shop.
- Bad, because it sends personal data to another service, costs money and is harder to explain.
