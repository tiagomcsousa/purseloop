---
status: Accepted
date: 2026-12-26
---

# 0016. Export files made in the browser

## Context and problem statement

Users want their entries as an Excel or CSV file, for a month, a year or everything. Where is the file made, and with what?

## Decision drivers

- Fast startup and few dependencies in the backend ([AWS constraints](../aws-constraints.md))
- API Gateway stops a request at 30 seconds and 10 MB
- Exact amounts and real dates in the file (ADR-0005)
- Personal data stays out of logs and other services (ADR-0011)

## Considered options

1. **In the browser, with our own small Excel writer**
2. In the browser, with a library
3. In the backend, with a library such as Apache POI

## Decision outcome

Chosen option: **Option 1**.

- The browser loads the chosen entries in pages of 500 and makes the file. The API has no export endpoint.
- The Excel file has one sheet with plain cells. `xlsx.ts` writes it, uncompressed.
- Expenses are negative, so that the sum of the Amount column is the balance. Each row names its currency, and currencies are never added together (ADR-0014).
- CSV uses the separators of the app's language, because Excel expects those of the user's country. A text that could run as a formula starts with an apostrophe.

### Consequences

- Good, because the backend stays as it is, however large the export.
- Good, because translated category and column names already exist in the browser.
- Good, because no library has to be downloaded or kept up to date.
- Bad, because we maintain a file format. Charts, formulas or several sheets would be a reason to choose a library.
- Bad, because another client would have to make its own files.
- Bad, because a CSV file made in English opens as one column in an Excel that expects semicolons. Excel is therefore the default format.

## Pros and cons of the options

### In the browser, with a library

- Good, because it supports far more of the format.
- Bad, because it adds a large dependency for one simple sheet.

### In the backend, with a library

- Good, because every client could use it.
- Bad, because it slows down startup, and a large export could reach the limits of API Gateway.
